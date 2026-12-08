import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const UpdateProductSchema = z.object({
  category_id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  image_url: z.string().trim().nullable().optional(),
  unit: z.enum(['kg', '500 gm', '250 gm', 'piece', 'bunch']).optional(),
  price_paise: z.number().int().min(0).optional(),
  discount_price_paise: z.number().int().min(0).nullable().optional(),
  min_order_qty: z.number().int().min(1).max(50).optional(),
  is_available: z.boolean().optional(),
  is_seasonal: z.boolean().optional(),
  is_featured: z.boolean().optional(),
  is_archived: z.boolean().optional(),
  sort_order: z.number().int().min(0).optional(),
  price_effective_from: z.string().optional(),
  price_change_reason: z.string().trim().max(200).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAdmin(async (adminUser) => {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = UpdateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid product update.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from('products')
      .select('*')
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
    }

    const { price_change_reason, ...updateFields } = parsed.data;
    const priceChanged =
      (updateFields.price_paise !== undefined &&
        updateFields.price_paise !== existing.price_paise) ||
      (updateFields.discount_price_paise !== undefined &&
        updateFields.discount_price_paise !== existing.discount_price_paise);

    const { data: updated, error } = await admin
      .from('products')
      .update({ ...updateFields, updated_by: adminUser.id })
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id)
      .select('*')
      .single();

    if (error || !updated) {
      return NextResponse.json({ error: error?.message || 'Update failed.' }, { status: 400 });
    }

    if (priceChanged) {
      const nowIso = new Date().toISOString();
      await Promise.all([
        admin.from('product_price_history').insert({
          shop_id: adminUser.shop_id,
          product_id: id,
          old_price_paise: existing.price_paise,
          new_price_paise: updated.price_paise,
          old_discount_price_paise: existing.discount_price_paise,
          new_discount_price_paise: updated.discount_price_paise,
          effective_from: updated.price_effective_from || nowIso,
          changed_by: adminUser.id,
          changed_by_name: adminUser.full_name,
          reason: price_change_reason || 'Daily price update',
        }),
        admin
          .from('shop_settings')
          .update({
            prices_last_updated_at: nowIso,
            prices_last_updated_by: adminUser.id,
          })
          .eq('shop_id', adminUser.shop_id),
      ]);
    }

    return NextResponse.json({ product: updated });
  });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAdmin(async (adminUser) => {
    const { id } = await context.params;
    const admin = createSupabaseAdminClient();
    // Soft-archive to preserve historical order references
    const { error } = await admin
      .from('products')
      .update({ is_archived: true, is_available: false, updated_by: adminUser.id })
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ archived: true });
  });
}
