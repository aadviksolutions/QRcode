import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const BulkPriceSchema = z.object({
  effective_from: z.string().optional(),
  reason: z.string().trim().max(200).optional(),
  updates: z
    .array(
      z.object({
        id: z.string().uuid(),
        price_paise: z.number().int().min(0),
        discount_price_paise: z.number().int().min(0).nullable().optional(),
        is_available: z.boolean(),
        is_seasonal: z.boolean().optional(),
      })
    )
    .min(1),
});

export async function POST(request: NextRequest) {
  return withAdmin(async (adminUser) => {
    const body = await request.json().catch(() => null);
    const parsed = BulkPriceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid bulk price payload.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const ids = parsed.data.updates.map((u) => u.id);
    const { data: existingRows } = await admin
      .from('products')
      .select('id, price_paise, discount_price_paise, is_available, is_seasonal')
      .eq('shop_id', adminUser.shop_id)
      .in('id', ids);

    const existingMap = new Map((existingRows ?? []).map((r) => [r.id, r]));
    const nowIso = new Date().toISOString();
    const effectiveFrom = parsed.data.effective_from || nowIso;
    const historyInserts: Array<Record<string, unknown>> = [];

    for (const item of parsed.data.updates) {
      const existing = existingMap.get(item.id);
      if (!existing) continue;

      const discountVal = item.discount_price_paise ?? null;
      const priceChanged =
        existing.price_paise !== item.price_paise ||
        existing.discount_price_paise !== discountVal;

      await admin
        .from('products')
        .update({
          price_paise: item.price_paise,
          discount_price_paise: discountVal,
          is_available: item.is_available,
          is_seasonal: item.is_seasonal ?? existing.is_seasonal,
          price_effective_from: effectiveFrom,
          updated_by: adminUser.id,
        })
        .eq('id', item.id)
        .eq('shop_id', adminUser.shop_id);

      if (priceChanged) {
        historyInserts.push({
          shop_id: adminUser.shop_id,
          product_id: item.id,
          old_price_paise: existing.price_paise,
          new_price_paise: item.price_paise,
          old_discount_price_paise: existing.discount_price_paise,
          new_discount_price_paise: discountVal,
          effective_from: effectiveFrom,
          changed_by: adminUser.id,
          changed_by_name: adminUser.full_name,
          reason: parsed.data.reason || 'Bulk daily price update',
        });
      }
    }

    if (historyInserts.length > 0) {
      await admin.from('product_price_history').insert(historyInserts);
    }

    await admin
      .from('shop_settings')
      .update({
        prices_last_updated_at: nowIso,
        prices_last_updated_by: adminUser.id,
      })
      .eq('shop_id', adminUser.shop_id);

    return NextResponse.json({
      updatedCount: parsed.data.updates.length,
      priceChangesLogged: historyInserts.length,
      pricesLastUpdatedAt: nowIso,
    });
  });
}
