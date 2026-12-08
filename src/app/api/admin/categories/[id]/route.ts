import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const UpdateCategorySchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAdmin(async (adminUser) => {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = UpdateCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid category update.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('categories')
      .update(parsed.data)
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ category: data });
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
      .from('categories')
      .delete()
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ deleted: true });
  });
}
