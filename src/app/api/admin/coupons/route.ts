import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const CouponSchema = z.object({
  code: z.string().trim().min(2).max(40).transform((s) => s.toUpperCase()),
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(250).nullable().optional(),
  discount_type: z.enum(['percentage', 'fixed']),
  discount_value: z.number().int().positive(),
  scope: z.enum(['cart', 'product', 'category']).optional(),
  target_product_id: z.string().uuid().nullable().optional(),
  target_category_id: z.string().uuid().nullable().optional(),
  min_cart_paise: z.number().int().min(0).optional(),
  max_discount_paise: z.number().int().min(0).nullable().optional(),
  usage_limit: z.number().int().positive().nullable().optional(),
  starts_at: z.string().nullable().optional(),
  ends_at: z.string().nullable().optional(),
  is_active: z.boolean().optional(),
  show_on_home: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  return withAdmin(async (adminUser) => {
    const body = await request.json().catch(() => null);
    const parsed = CouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid coupon details.' }, { status: 400 });
    }

    if (parsed.data.discount_type === 'percentage' && parsed.data.discount_value > 100) {
      return NextResponse.json({ error: 'Percentage discount cannot exceed 100%.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('coupons')
      .insert({
        shop_id: adminUser.shop_id,
        ...parsed.data,
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ coupon: data }, { status: 201 });
  });
}
