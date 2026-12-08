import { NextRequest, NextResponse } from 'next/server';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function GET(request: NextRequest) {
  return withAdmin(async (adminUser) => {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q')?.trim() || '';
    const customerId = searchParams.get('customerId');

    const admin = createSupabaseAdminClient();

    if (customerId) {
      const { data: orders } = await admin
        .from('orders')
        .select('*, order_items(*)')
        .eq('shop_id', adminUser.shop_id)
        .eq('customer_id', customerId)
        .order('placed_at', { ascending: false })
        .limit(50);

      return NextResponse.json({ orders: orders ?? [] });
    }

    let query = admin
      .from('customers')
      .select('*')
      .eq('shop_id', adminUser.shop_id)
      .order('last_order_at', { ascending: false })
      .limit(100);

    if (q) {
      query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%`);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ customers: data ?? [] });
  });
}
