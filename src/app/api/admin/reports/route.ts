import { NextRequest, NextResponse } from 'next/server';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { buildSalesReport, type OrderWithItems } from '@/lib/reports';
import type { QrCode } from '@/types/database';

export async function GET(request: NextRequest) {
  return withAdmin(async (adminUser) => {
    const { searchParams } = new URL(request.url);
    const period = searchParams.get('period') || 'daily'; // daily | weekly | monthly | custom
    const fromParam = searchParams.get('from');
    const toParam = searchParams.get('to');

    const now = new Date();
    let startDate: Date;
    let endDate = new Date(now);

    if (period === 'custom' && fromParam) {
      startDate = new Date(`${fromParam}T00:00:00+05:30`);
      endDate = toParam ? new Date(`${toParam}T23:59:59+05:30`) : now;
    } else if (period === 'weekly') {
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (period === 'monthly') {
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else {
      // Today in Asia/Kolkata
      const istToday = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
      }).format(now);
      startDate = new Date(`${istToday}T00:00:00+05:30`);
    }

    const admin = createSupabaseAdminClient();
    const [ordersRes, qrRes] = await Promise.all([
      admin
        .from('orders')
        .select('*, order_items(*)')
        .eq('shop_id', adminUser.shop_id)
        .gte('placed_at', startDate.toISOString())
        .lte('placed_at', endDate.toISOString())
        .order('placed_at', { ascending: false }),
      admin.from('qr_codes').select('*').eq('shop_id', adminUser.shop_id),
    ]);

    const report = buildSalesReport(
      (ordersRes.data ?? []) as OrderWithItems[],
      (qrRes.data ?? []) as QrCode[]
    );

    return NextResponse.json({
      period,
      from: startDate.toISOString(),
      to: endDate.toISOString(),
      ...report,
    });
  });
}
