import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { calculateOrderTotals } from '@/lib/pricing';
import { generateOrderNumber, generateSecureToken, hashToken } from '@/lib/tokens';
import { isValidIndianPhone, normalizeIndianPhone } from '@/lib/format';
import { checkRateLimit } from '@/lib/rate-limit';
import { getRazorpayClient, isRazorpayConfigured } from '@/lib/razorpay';
import { notifyNewOrderToAdmin, notifyOrderStatusToCustomer } from '@/lib/whatsapp';
import type {
  Coupon,
  DeliveryArea,
  DeliverySettings,
  Order,
  OrderItem,
  OrderSourceChannel,
  Product,
  Shop,
  ShopSettings,
} from '@/types/database';

const CreateOrderSchema = z.object({
  shopId: z.string().uuid(),
  customerName: z.string().trim().min(2, 'Please enter your name.').max(100),
  customerPhone: z.string().trim().refine(isValidIndianPhone, 'Please enter a valid 10-digit mobile number.'),
  fulfilmentType: z.enum(['pickup', 'delivery']),
  deliveryAddress: z.string().trim().max(400).nullable().optional(),
  deliveryLandmark: z.string().trim().max(150).nullable().optional(),
  deliveryInstructions: z.string().trim().max(250).nullable().optional(),
  deliveryAreaId: z.string().uuid().nullable().optional(),
  paymentMethod: z.enum(['cash', 'upi']),
  customerNotes: z.string().trim().max(300).nullable().optional(),
  couponCode: z.string().trim().max(40).nullable().optional(),
  qrCode: z.string().trim().max(80).nullable().optional(),
  idempotencyKey: z.string().trim().min(8).max(128).nullable().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().positive().max(200),
      })
    )
    .min(1, 'Your cart is empty.'),
});

export async function POST(request: NextRequest) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
  }

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const rate = checkRateLimit(`order:${clientIp}`, 15, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many order attempts. Please wait a few minutes and try again.' },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = CreateOrderSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || 'Invalid order details.';
    return NextResponse.json(
      { error: firstIssue, details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (input.fulfilmentType === 'delivery' && (!input.deliveryAddress || input.deliveryAddress.trim().length < 5)) {
    return NextResponse.json(
      { error: 'Delivery address is required for home delivery.' },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();

  // 1. Idempotency check to prevent duplicate orders from double clicks or retries
  if (input.idempotencyKey) {
    const { data: existingOrder } = await admin
      .from('orders')
      .select('*, order_items(*)')
      .eq('shop_id', input.shopId)
      .eq('idempotency_key', input.idempotencyKey)
      .maybeSingle();

    if (existingOrder) {
      return NextResponse.json({
        order: existingOrder,
        items: existingOrder.order_items ?? [],
        deduplicated: true,
      });
    }
  }

  const productIds = [...new Set(input.items.map((i) => i.productId))];

  // 2. Fetch authoritative shop, settings, products, delivery & coupon from DB
  const [shopRes, settingsRes, deliveryRes, productsRes, areaRes, couponRes, qrRes] =
    await Promise.all([
      admin.from('shops').select('*').eq('id', input.shopId).eq('is_active', true).single(),
      admin.from('shop_settings').select('*').eq('shop_id', input.shopId).single(),
      admin.from('delivery_settings').select('*').eq('shop_id', input.shopId).single(),
      admin.from('products').select('*').eq('shop_id', input.shopId).in('id', productIds),
      input.deliveryAreaId
        ? admin
            .from('delivery_areas')
            .select('*')
            .eq('shop_id', input.shopId)
            .eq('id', input.deliveryAreaId)
            .eq('is_active', true)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      input.couponCode
        ? admin
            .from('coupons')
            .select('*')
            .eq('shop_id', input.shopId)
            .ilike('code', input.couponCode.trim())
            .maybeSingle()
        : Promise.resolve({ data: null }),
      input.qrCode
        ? admin
            .from('qr_codes')
            .select('*')
            .eq('shop_id', input.shopId)
            .eq('code', input.qrCode.trim())
            .eq('is_active', true)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  if (!shopRes.data || !settingsRes.data || !deliveryRes.data) {
    return NextResponse.json({ error: 'Shop not found or inactive.' }, { status: 404 });
  }

  const shop = shopRes.data as Shop;
  const shopSettings = settingsRes.data as ShopSettings;
  const deliverySettings = deliveryRes.data as DeliverySettings;

  if (input.couponCode && !couponRes.data) {
    return NextResponse.json(
      { error: `Coupon "${input.couponCode}" is invalid.` },
      { status: 400 }
    );
  }

  const productsById = new Map<string, Product>(
    ((productsRes.data ?? []) as Product[]).map((p) => [p.id, p])
  );

  const calc = calculateOrderTotals({
    requestedItems: input.items,
    productsById,
    fulfilmentType: input.fulfilmentType,
    deliverySettings,
    deliveryArea: (areaRes.data as DeliveryArea) ?? null,
    shopSettings,
    coupon: (couponRes.data as Coupon) ?? null,
  });

  if (!calc.valid) {
    return NextResponse.json({ error: calc.error }, { status: 400 });
  }

  // 3. Upsert Customer record
  const normalizedPhone = normalizeIndianPhone(input.customerPhone);
  const { data: existingCustomer } = await admin
    .from('customers')
    .select('*')
    .eq('shop_id', shop.id)
    .eq('phone', normalizedPhone)
    .maybeSingle();

  let customerId: string;
  if (existingCustomer) {
    customerId = existingCustomer.id;
    await admin
      .from('customers')
      .update({
        name: input.customerName,
        total_orders: existingCustomer.total_orders + 1,
        total_spent_paise: Number(existingCustomer.total_spent_paise) + calc.totalPaise,
        last_order_at: new Date().toISOString(),
      })
      .eq('id', customerId);
  } else {
    const { data: newCustomer, error: custErr } = await admin
      .from('customers')
      .insert({
        shop_id: shop.id,
        name: input.customerName,
        phone: normalizedPhone,
        total_orders: 1,
        total_spent_paise: calc.totalPaise,
        last_order_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (custErr || !newCustomer) {
      return NextResponse.json({ error: 'Failed to create customer profile.' }, { status: 500 });
    }
    customerId = newCustomer.id;
  }

  // 4. Generate order number, tracking token, and customer repeat-order access token
  const orderNumber = generateOrderNumber();
  const trackingToken = generateSecureToken(24);
  const rawCustomerToken = generateSecureToken(24);
  const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();

  await admin.from('customer_access_tokens').insert({
    shop_id: shop.id,
    customer_id: customerId,
    token_hash: hashToken(rawCustomerToken),
    expires_at: expiresAt,
  });

  const sourceChannel: OrderSourceChannel = qrRes.data
    ? (qrRes.data.channel as OrderSourceChannel)
    : 'direct';

  // 5. Insert Order
  const { data: createdOrder, error: orderErr } = await admin
    .from('orders')
    .insert({
      shop_id: shop.id,
      order_number: orderNumber,
      tracking_token: trackingToken,
      idempotency_key: input.idempotencyKey ?? null,
      customer_id: customerId,
      customer_name: input.customerName,
      customer_phone: normalizedPhone,
      qr_code_id: qrRes.data?.id ?? null,
      source_channel: sourceChannel,
      fulfilment_type: input.fulfilmentType,
      delivery_address: input.fulfilmentType === 'delivery' ? input.deliveryAddress?.trim() : null,
      delivery_landmark: input.fulfilmentType === 'delivery' ? input.deliveryLandmark?.trim() || null : null,
      delivery_instructions:
        input.fulfilmentType === 'delivery' ? input.deliveryInstructions?.trim() || null : null,
      delivery_area_id: input.fulfilmentType === 'delivery' ? input.deliveryAreaId ?? null : null,
      customer_notes: input.customerNotes?.trim() || null,
      payment_method: input.paymentMethod,
      payment_status: 'pending',
      order_status: 'placed',
      subtotal_paise: calc.subtotalPaise,
      discount_paise: calc.discountPaise,
      delivery_fee_paise: calc.deliveryFeePaise,
      tax_paise: calc.taxPaise,
      total_paise: calc.totalPaise,
      coupon_id: calc.appliedCoupon?.id ?? null,
      coupon_code: calc.appliedCoupon?.code ?? null,
    })
    .select('*')
    .single();

  if (orderErr || !createdOrder) {
    return NextResponse.json(
      { error: 'Could not place order. Please try again.' },
      { status: 500 }
    );
  }

  // 6. Insert Order Item Snapshots & Status History
  const orderItemsPayload = calc.items.map((item) => ({
    order_id: createdOrder.id,
    product_id: item.product.id,
    product_name_snapshot: item.product.name,
    unit_snapshot: item.product.unit,
    unit_price_paise_snapshot: item.unitPricePaise,
    quantity: item.quantity,
    line_total_paise: item.lineTotalPaise,
  }));

  const { data: insertedItems } = await admin
    .from('order_items')
    .insert(orderItemsPayload)
    .select('*');

  await admin.from('order_status_history').insert({
    order_id: createdOrder.id,
    status: 'placed',
    note: 'Order placed by customer.',
  });

  if (calc.appliedCoupon && calc.discountPaise > 0) {
    await Promise.all([
      admin.from('coupon_usage').insert({
        coupon_id: calc.appliedCoupon.id,
        order_id: createdOrder.id,
        customer_id: customerId,
        discount_paise: calc.discountPaise,
      }),
      admin
        .from('coupons')
        .update({ used_count: calc.appliedCoupon.used_count + 1 })
        .eq('id', calc.appliedCoupon.id),
    ]);
  }

  // 7. Create Payment record (and Razorpay order if UPI + configured)
  let razorpayOrder: { id: string; amount: number; currency: string; keyId: string } | null = null;

  if (
    input.paymentMethod === 'upi' &&
    shopSettings.razorpay_enabled &&
    isRazorpayConfigured() &&
    calc.totalPaise > 0
  ) {
    try {
      const rzp = getRazorpayClient();
      const rzpOrder = await rzp.orders.create({
        amount: calc.totalPaise,
        currency: 'INR',
        receipt: orderNumber,
        notes: {
          order_id: createdOrder.id,
          shop_id: shop.id,
          order_number: orderNumber,
        },
      });

      razorpayOrder = {
        id: rzpOrder.id,
        amount: Number(rzpOrder.amount),
        currency: rzpOrder.currency,
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID!,
      };

      await admin.from('payments').insert({
        shop_id: shop.id,
        order_id: createdOrder.id,
        method: 'upi',
        status: 'pending',
        amount_paise: calc.totalPaise,
        gateway: 'razorpay',
        gateway_order_id: rzpOrder.id,
      });
    } catch {
      // Fallback: keep payment pending so customer/admin can retry or collect manually
      await admin.from('payments').insert({
        shop_id: shop.id,
        order_id: createdOrder.id,
        method: 'upi',
        status: 'pending',
        amount_paise: calc.totalPaise,
        gateway: 'razorpay_init_failed',
      });
    }
  } else {
    await admin.from('payments').insert({
      shop_id: shop.id,
      order_id: createdOrder.id,
      method: input.paymentMethod,
      status: 'pending',
      amount_paise: calc.totalPaise,
      gateway: input.paymentMethod === 'upi' ? 'manual_upi' : 'cash',
    });
  }

  // 8. Trigger WhatsApp Notifications (gracefully skips if unconfigured)
  const orderTyped = createdOrder as Order;
  const itemsTyped = (insertedItems ?? []) as OrderItem[];

  if (shopSettings.notify_customer_on_status) {
    await notifyOrderStatusToCustomer({ shop, order: orderTyped, status: 'placed' }).catch(
      () => null
    );
  }
  if (shopSettings.notify_admin_on_new_order) {
    await notifyNewOrderToAdmin({ shop, order: orderTyped, items: itemsTyped }).catch(() => null);
  }

  return NextResponse.json(
    {
      order: orderTyped,
      items: itemsTyped,
      customerAccessToken: rawCustomerToken,
      razorpayOrder,
    },
    { status: 201 }
  );
}
