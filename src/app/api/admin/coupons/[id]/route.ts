import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const UpdateCouponSchema = z.object({
  is_active: z.boolean().optional(),
  show_on_home: z.boolean().optional(),
  title: z.string().trim().min(2).max(100).optional(),
  discount_value: z.number().int().positive().optional(),
  min_cart_paise: z.number().int().min(0).optional(),
  max_discount_paise: z.number().int().min(0).nullable().optional(),
  usage_limit: z.number().int().positive().nullable().optional(),
  ends_at: z.string().nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAdmin(async (adminUser) => {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = UpdateCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid coupon update.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('coupons')
      .update(parsed.data)
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ coupon: data });
  });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAdmin(async (adminUser) => {
    const { id } = await context.params;
    const admin = createSupabaseAdminClient();
    const { error } = await admin
      .from('coupons')
      .delete()
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ deleted: true });
  });
}
