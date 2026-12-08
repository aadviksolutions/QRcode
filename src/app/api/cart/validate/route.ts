import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { calculateOrderTotals } from '@/lib/pricing';
import type { Coupon, DeliveryArea, DeliverySettings, Product, ShopSettings } from '@/types/database';

const ValidateCartSchema = z.object({
  shopId: z.string().uuid(),
  items: z.array(
    z.object({
      productId: z.string().uuid(),
      quantity: z.number().int().positive(),
    })
  ),
  fulfilmentType: z.enum(['pickup', 'delivery']),
  deliveryAreaId: z.string().uuid().nullable().optional(),
  couponCode: z.string().trim().max(40).nullable().optional(),
});

export async function POST(request: NextRequest) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = ValidateCartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid cart payload.', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { shopId, items, fulfilmentType, deliveryAreaId, couponCode } = parsed.data;
  const admin = createSupabaseAdminClient();

  const productIds = [...new Set(items.map((i) => i.productId))];
  const [productsRes, deliveryRes, settingsRes, areaRes, couponRes] = await Promise.all([
    admin.from('products').select('*').eq('shop_id', shopId).in('id', productIds),
    admin.from('delivery_settings').select('*').eq('shop_id', shopId).single(),
    admin.from('shop_settings').select('tax_enabled, tax_percent_bps').eq('shop_id', shopId).single(),
    deliveryAreaId
      ? admin
          .from('delivery_areas')
          .select('*')
          .eq('shop_id', shopId)
          .eq('id', deliveryAreaId)
          .eq('is_active', true)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    couponCode
      ? admin
          .from('coupons')
          .select('*')
          .eq('shop_id', shopId)
          .ilike('code', couponCode.trim())
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  if (!deliveryRes.data || !settingsRes.data) {
    return NextResponse.json({ error: 'Shop configuration not found.' }, { status: 404 });
  }

  if (couponCode && !couponRes.data) {
    return NextResponse.json({ valid: false, error: `Coupon "${couponCode}" not found.` }, { status: 400 });
  }

  const productsById = new Map<string, Product>(
    ((productsRes.data ?? []) as Product[]).map((p) => [p.id, p])
  );

  const calc = calculateOrderTotals({
    requestedItems: items,
    productsById,
    fulfilmentType,
    deliverySettings: deliveryRes.data as DeliverySettings,
    deliveryArea: (areaRes.data as DeliveryArea) ?? null,
    shopSettings: settingsRes.data as Pick<ShopSettings, 'tax_enabled' | 'tax_percent_bps'>,
    coupon: (couponRes.data as Coupon) ?? null,
  });

  if (!calc.valid) {
    return NextResponse.json({ valid: false, error: calc.error }, { status: 400 });
  }

  return NextResponse.json({
    valid: true,
    subtotalPaise: calc.subtotalPaise,
    discountPaise: calc.discountPaise,
    deliveryFeePaise: calc.deliveryFeePaise,
    taxPaise: calc.taxPaise,
    totalPaise: calc.totalPaise,
    appliedCoupon: calc.appliedCoupon
      ? { id: calc.appliedCoupon.id, code: calc.appliedCoupon.code, title: calc.appliedCoupon.title }
      : null,
    items: calc.items.map((i) => ({
      productId: i.product.id,
      name: i.product.name,
      unit: i.product.unit,
      unitPricePaise: i.unitPricePaise,
      quantity: i.quantity,
      lineTotalPaise: i.lineTotalPaise,
    })),
  });
}
