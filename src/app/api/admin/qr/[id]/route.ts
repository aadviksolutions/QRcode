import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { generateSecureToken } from '@/lib/tokens';

const UpdateQrSchema = z.object({
  label: z.string().trim().min(2).max(100).optional(),
  is_active: z.boolean().optional(),
  include_logo: z.boolean().optional(),
  regenerate: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAdmin(async (adminUser) => {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = UpdateQrSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid QR update.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from('qr_codes')
      .select('*')
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: 'QR code not found.' }, { status: 404 });
    }

    const { regenerate, ...fields } = parsed.data;
    const updateData: Record<string, unknown> = { ...fields };

    if (regenerate) {
      const prefix =
        existing.channel === 'shop_qr'
          ? 'SHOP'
          : existing.channel === 'home_qr'
            ? 'HOME'
            : 'CAMP';
      updateData.code = `${prefix}-${generateSecureToken(4).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;
      updateData.is_active = true;
    }

    const { data, error } = await admin
      .from('qr_codes')
      .update(updateData)
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ qrCode: data });
  });
}
