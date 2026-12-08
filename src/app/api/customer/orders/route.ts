import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { hashToken } from '@/lib/tokens';
import { getEffectiveProductPricePaise } from '@/lib/pricing';
import type { Product } from '@/types/database';

export async function GET(request: NextRequest) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const rawToken = searchParams.get('token') || request.headers.get('x-customer-token') || '';

  if (!rawToken || rawToken.length < 16) {
    return NextResponse.json({ error: 'Invalid or missing customer access link.' }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const tokenHash = hashToken(rawToken);

  const { data: tokenRow } = await admin
    .from('customer_access_tokens')
    .select('*')
    .eq('token_hash', tokenHash)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();

  if (!tokenRow) {
    return NextResponse.json({ error: 'This order history link is invalid or expired.' }, { status: 404 });
  }

  await admin
    .from('customer_access_tokens')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', tokenRow.id);

  const [customerRes, shopRes, ordersRes, productsRes] = await Promise.all([
    admin.from('customers').select('id, name, phone, total_orders').eq('id', tokenRow.customer_id).single(),
    admin.from('shops').select('id, name, slug, contact_phone, whatsapp_phone').eq('id', tokenRow.shop_id).single(),
    admin
      .from('orders')
      .select('id, order_number, tracking_token, fulfilment_type, payment_method, payment_status, order_status, total_paise, placed_at, order_items(*)')
      .eq('customer_id', tokenRow.customer_id)
      .order('placed_at', { ascending: false })
      .limit(20),
    admin
      .from('products')
      .select('*')
      .eq('shop_id', tokenRow.shop_id)
      .eq('is_archived', false),
  ]);

  const productsById = new Map<string, Product>(
    ((productsRes.data ?? []) as Product[]).map((p) => [p.id, p])
  );

  const enrichedOrders = (ordersRes.data ?? []).map((ord) => ({
    ...ord,
    items: (ord.order_items ?? []).map((item: {
      id: string;
      product_id: string | null;
      product_name_snapshot: string;
      unit_snapshot: string;
      unit_price_paise_snapshot: number;
      quantity: number;
    }) => {
      const currentProduct = item.product_id ? productsById.get(item.product_id) : undefined;
      const isAvailableNow = Boolean(currentProduct && currentProduct.is_available);
      const currentPricePaise = currentProduct
        ? getEffectiveProductPricePaise(currentProduct)
        : null;

      return {
        ...item,
        isAvailableNow,
        currentPricePaise,
        currentUnit: currentProduct?.unit ?? item.unit_snapshot,
      };
    }),
  }));

  return NextResponse.json({
    customer: customerRes.data,
    shop: shopRes.data,
    orders: enrichedOrders,
  });
}
