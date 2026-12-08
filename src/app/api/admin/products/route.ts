import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { slugify } from '@/lib/format';

const ProductSchema = z.object({
  category_id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).nullable().optional(),
  image_url: z.string().trim().nullable().optional(),
  unit: z.enum(['kg', '500 gm', '250 gm', 'piece', 'bunch']),
  price_paise: z.number().int().min(0),
  discount_price_paise: z.number().int().min(0).nullable().optional(),
  min_order_qty: z.number().int().min(1).max(50).optional(),
  is_available: z.boolean().optional(),
  is_seasonal: z.boolean().optional(),
  is_featured: z.boolean().optional(),
  sort_order: z.number().int().min(0).optional(),
});

export async function POST(request: NextRequest) {
  return withAdmin(async (adminUser) => {
    const body = await request.json().catch(() => null);
    const parsed = ProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid product data.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const slug = `${slugify(parsed.data.name)}-${Date.now().toString(36).slice(-4)}`;

    const { data: product, error } = await admin
      .from('products')
      .insert({
        shop_id: adminUser.shop_id,
        category_id: parsed.data.category_id ?? null,
        name: parsed.data.name,
        slug,
        description: parsed.data.description ?? '',
        image_url: parsed.data.image_url ?? '',
        unit: parsed.data.unit,
        price_paise: parsed.data.price_paise,
        discount_price_paise: parsed.data.discount_price_paise ?? null,
        min_order_qty: parsed.data.min_order_qty ?? 1,
        is_available: parsed.data.is_available ?? true,
        is_seasonal: parsed.data.is_seasonal ?? false,
        is_featured: parsed.data.is_featured ?? false,
        sort_order: parsed.data.sort_order ?? 0,
        updated_by: adminUser.id,
      })
      .select('*')
      .single();

    if (error || !product) {
      return NextResponse.json({ error: error?.message || 'Failed to create product.' }, { status: 400 });
    }

    await admin
      .from('shop_settings')
      .update({
        prices_last_updated_at: new Date().toISOString(),
        prices_last_updated_by: adminUser.id,
      })
      .eq('shop_id', adminUser.shop_id);

    return NextResponse.json({ product }, { status: 201 });
  });
}
