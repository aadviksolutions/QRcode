import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { generateSecureToken } from '@/lib/tokens';

const CreateQrSchema = z.object({
  label: z.string().trim().min(2).max(100),
  channel: z.enum(['shop_qr', 'home_qr', 'campaign_qr']),
  campaign_name: z.string().trim().max(100).nullable().optional(),
  include_logo: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  return withAdmin(async (adminUser) => {
    const body = await request.json().catch(() => null);
    const parsed = CreateQrSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid QR code payload.' }, { status: 400 });
    }

    const prefix =
      parsed.data.channel === 'shop_qr'
        ? 'SHOP'
        : parsed.data.channel === 'home_qr'
          ? 'HOME'
          : 'CAMP';
    const code = `${prefix}-${generateSecureToken(4).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('qr_codes')
      .insert({
        shop_id: adminUser.shop_id,
        code,
        label: parsed.data.label,
        channel: parsed.data.channel,
        campaign_name: parsed.data.campaign_name || '',
        include_logo: parsed.data.include_logo ?? true,
        is_active: true,
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ qrCode: data }, { status: 201 });
  });
}
