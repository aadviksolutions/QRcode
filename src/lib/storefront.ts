import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getDefaultShopSlug, isSupabaseAdminConfigured } from '@/lib/supabase/config';
import type {
  Category,
  Coupon,
  DeliveryArea,
  DeliverySettings,
  Product,
  Shop,
  ShopSettings,
  StorefrontPayload,
} from '@/types/database';

export async function getStorefrontData(shopSlug?: string): Promise<StorefrontPayload | null> {
  if (!isSupabaseAdminConfigured()) {
    return null;
  }

  const admin = createSupabaseAdminClient();
  const slug = shopSlug || getDefaultShopSlug();

  let { data: shop } = await admin
    .from('shops')
    .select('*')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  if (!shop) {
    // Fallback to first active shop if default slug was customized
    const { data: firstShop } = await admin
      .from('shops')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    shop = firstShop;
  }

  if (!shop) return null;

  const [
    settingsRes,
    deliverySettingsRes,
    deliveryAreasRes,
    categoriesRes,
    productsRes,
    couponsRes,
  ] = await Promise.all([
    admin
      .from('shop_settings')
      .select(
        'id, shop_id, tax_enabled, tax_percent_bps, upi_vpa, razorpay_enabled, whatsapp_enabled, notify_admin_on_new_order, notify_customer_on_status, prices_last_updated_at, updated_at'
      )
      .eq('shop_id', shop.id)
      .maybeSingle(),
    admin.from('delivery_settings').select('*').eq('shop_id', shop.id).maybeSingle(),
    admin
      .from('delivery_areas')
      .select('*')
      .eq('shop_id', shop.id)
      .eq('is_active', true)
      .order('name', { ascending: true }),
    admin
      .from('categories')
      .select('*')
      .eq('shop_id', shop.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    admin
      .from('products')
      .select('*')
      .eq('shop_id', shop.id)
      .eq('is_archived', false)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    admin
      .from('coupons')
      .select('*')
      .eq('shop_id', shop.id)
      .eq('is_active', true)
      .eq('show_on_home', true)
      .order('created_at', { ascending: false }),
  ]);

  const now = new Date();
  const activeOffers = ((couponsRes.data ?? []) as Coupon[]).filter((c) => {
    if (c.starts_at && new Date(c.starts_at) > now) return false;
    if (c.ends_at && new Date(c.ends_at) < now) return false;
    if (c.usage_limit !== null && c.used_count >= c.usage_limit) return false;
    return true;
  });

  const defaultSettings: Omit<ShopSettings, 'prices_last_updated_by'> = {
    id: '',
    shop_id: shop.id,
    tax_enabled: false,
    tax_percent_bps: 0,
    upi_vpa: '',
    razorpay_enabled: false,
    whatsapp_enabled: false,
    notify_admin_on_new_order: true,
    notify_customer_on_status: true,
    prices_last_updated_at: shop.updated_at,
    updated_at: shop.updated_at,
  };

  const defaultDelivery: DeliverySettings = {
    id: '',
    shop_id: shop.id,
    pickup_enabled: true,
    delivery_enabled: true,
    delivery_charge_paise: 0,
    min_order_paise: 0,
    free_delivery_threshold_paise: null,
    estimated_prep_minutes: 15,
    estimated_delivery_minutes: 35,
    pickup_instructions: 'Show your order number at the counter.',
    updated_at: shop.updated_at,
  };

  return {
    shop: shop as Shop,
    settings: (settingsRes.data as Omit<ShopSettings, 'prices_last_updated_by'>) ?? defaultSettings,
    deliverySettings: (deliverySettingsRes.data as DeliverySettings) ?? defaultDelivery,
    deliveryAreas: (deliveryAreasRes.data ?? []) as DeliveryArea[],
    categories: (categoriesRes.data ?? []) as Category[],
    products: (productsRes.data ?? []) as Product[],
    offers: activeOffers,
  };
}
