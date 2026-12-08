import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { slugify } from '@/lib/format';

const CreateCategorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  sort_order: z.number().int().min(0).optional(),
});

export async function POST(request: NextRequest) {
  return withAdmin(async (adminUser) => {
    const body = await request.json().catch(() => null);
    const parsed = CreateCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid category name.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const slug = `${slugify(parsed.data.name)}-${Date.now().toString(36).slice(-3)}`;

    const { data, error } = await admin
      .from('categories')
      .insert({
        shop_id: adminUser.shop_id,
        name: parsed.data.name,
        slug,
        sort_order: parsed.data.sort_order ?? 0,
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ category: data }, { status: 201 });
  });
}
