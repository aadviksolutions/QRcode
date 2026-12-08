import { NextRequest, NextResponse } from 'next/server';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function GET(request: NextRequest) {
  return withAdmin(async (adminUser) => {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const fulfilment = searchParams.get('fulfilment');
    const payment = searchParams.get('payment');

    const admin = createSupabaseAdminClient();
    let query = admin
      .from('orders')
      .select('*, order_items(*), payments(*)')
      .eq('shop_id', adminUser.shop_id)
      .order('placed_at', { ascending: false })
      .limit(150);

    if (status && status !== 'all') {
      if (status === 'active') {
        query = query.in('order_status', ['accepted', 'preparing', 'ready', 'out_for_delivery']);
      } else {
        query = query.eq('order_status', status);
      }
    }
    if (fulfilment && fulfilment !== 'all') {
      query = query.eq('fulfilment_type', fulfilment);
    }
    if (payment && payment !== 'all') {
      query = query.eq('payment_method', payment);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ orders: data ?? [] });
  });
}
