import { NextRequest, NextResponse } from 'next/server';
import { getStorefrontData } from '@/lib/storefront';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const shopSlug = searchParams.get('shop') || undefined;
  const qrCode = searchParams.get('qr') || undefined;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'Database is not configured. Please set Supabase environment variables.' },
      { status: 503 }
    );
  }

  const data = await getStorefrontData(shopSlug);
  if (!data) {
    return NextResponse.json({ error: 'Shop not found.' }, { status: 404 });
  }

  let qrContext: { qrCodeId: string; channel: string; campaignName: string | null } | null = null;
  if (qrCode) {
    const admin = createSupabaseAdminClient();
    const { data: qrRows } = await admin.rpc('increment_qr_scan', { p_code: qrCode });
    const matched = Array.isArray(qrRows) ? qrRows[0] : qrRows;
    if (matched) {
      qrContext = {
        qrCodeId: matched.qr_code_id,
        channel: matched.channel,
        campaignName: matched.campaign_name ?? null,
      };
    }
  }

  return NextResponse.json({ ...data, qrContext });
}
