import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const { token } = await context.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ error: 'Invalid tracking link.' }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: order, error } = await admin
    .from('orders')
    .select(
      'id, shop_id, order_number, tracking_token, customer_name, fulfilment_type, delivery_address, delivery_landmark, delivery_instructions, delivery_person_name, delivery_notes, customer_notes, payment_method, payment_status, order_status, rejection_reason, subtotal_paise, discount_paise, delivery_fee_paise, tax_paise, total_paise, coupon_code, placed_at, updated_at'
    )
    .eq('tracking_token', token)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  const [itemsRes, historyRes, shopRes, deliveryRes] = await Promise.all([
    admin.from('order_items').select('*').eq('order_id', order.id),
    admin
      .from('order_status_history')
      .select('id, status, note, created_at')
      .eq('order_id', order.id)
      .order('created_at', { ascending: true }),
    admin
      .from('shops')
      .select('id, name, slug, logo_url, contact_phone, whatsapp_phone, address, opening_hours')
      .eq('id', order.shop_id)
      .single(),
    admin
      .from('delivery_settings')
      .select('estimated_prep_minutes, estimated_delivery_minutes, pickup_instructions')
      .eq('shop_id', order.shop_id)
      .maybeSingle(),
  ]);

  return NextResponse.json({
    order,
    items: itemsRes.data ?? [],
    statusHistory: historyRes.data ?? [],
    shop: shopRes.data,
    deliveryInfo: deliveryRes.data,
  });
}
