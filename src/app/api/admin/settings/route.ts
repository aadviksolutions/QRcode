import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const SettingsSchema = z.object({
  shop: z
    .object({
      name: z.string().trim().min(2).max(120),
      logo_url: z.string().trim().nullable().optional(),
      contact_phone: z.string().trim().max(25),
      whatsapp_phone: z.string().trim().max(25),
      address: z.string().trim().max(300),
      opening_hours: z.string().trim().max(120),
      location_text: z.string().trim().max(200).nullable().optional(),
    })
    .optional(),
  settings: z
    .object({
      tax_enabled: z.boolean(),
      tax_percent_bps: z.number().int().min(0).max(5000),
      upi_vpa: z.string().trim().max(100).nullable().optional(),
      razorpay_enabled: z.boolean(),
      whatsapp_enabled: z.boolean(),
      notify_admin_on_new_order: z.boolean(),
      notify_customer_on_status: z.boolean(),
    })
    .optional(),
  delivery: z
    .object({
      pickup_enabled: z.boolean(),
      delivery_enabled: z.boolean(),
      delivery_charge_paise: z.number().int().min(0),
      min_order_paise: z.number().int().min(0),
      free_delivery_threshold_paise: z.number().int().min(0).nullable(),
      estimated_prep_minutes: z.number().int().min(1).max(240),
      estimated_delivery_minutes: z.number().int().min(1).max(360),
      pickup_instructions: z.string().trim().max(300).nullable().optional(),
    })
    .optional(),
  newDeliveryArea: z
    .object({
      name: z.string().trim().min(2).max(100),
      pincode: z.string().trim().max(12).optional(),
      custom_fee_paise: z.number().int().min(0).nullable().optional(),
    })
    .optional(),
  deleteDeliveryAreaId: z.string().uuid().optional(),
});

export async function PATCH(request: NextRequest) {
  return withAdmin(async (adminUser) => {
    const body = await request.json().catch(() => null);
    const parsed = SettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid settings data.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const shopId = adminUser.shop_id;
    const { shop, settings, delivery, newDeliveryArea, deleteDeliveryAreaId } = parsed.data;

    if (shop) {
      await admin.from('shops').update(shop).eq('id', shopId);
    }
    if (settings) {
      await admin.from('shop_settings').update(settings).eq('shop_id', shopId);
    }
    if (delivery) {
      await admin.from('delivery_settings').update(delivery).eq('shop_id', shopId);
    }
    if (newDeliveryArea) {
      await admin.from('delivery_areas').insert({
        shop_id: shopId,
        name: newDeliveryArea.name,
        pincode: newDeliveryArea.pincode || '',
        custom_fee_paise: newDeliveryArea.custom_fee_paise ?? null,
      });
    }
    if (deleteDeliveryAreaId) {
      await admin
        .from('delivery_areas')
        .delete()
        .eq('id', deleteDeliveryAreaId)
        .eq('shop_id', shopId);
    }

    return NextResponse.json({ updated: true });
  });
}
