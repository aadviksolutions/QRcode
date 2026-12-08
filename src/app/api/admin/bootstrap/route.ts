import { NextResponse } from 'next/server';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isRazorpayConfigured } from '@/lib/razorpay';
import { isWhatsAppConfigured } from '@/lib/whatsapp';

export async function GET() {
  return withAdmin(async (adminUser) => {
    const admin = createSupabaseAdminClient();
    const shopId = adminUser.shop_id;

    const [
      shopRes,
      settingsRes,
      deliveryRes,
      areasRes,
      categoriesRes,
      productsRes,
      priceHistoryRes,
      qrRes,
      couponsRes,
      ordersRes,
      customersRes,
      notificationsRes,
    ] = await Promise.all([
      admin.from('shops').select('*').eq('id', shopId).single(),
      admin.from('shop_settings').select('*').eq('shop_id', shopId).single(),
      admin.from('delivery_settings').select('*').eq('shop_id', shopId).single(),
      admin.from('delivery_areas').select('*').eq('shop_id', shopId).order('name'),
      admin.from('categories').select('*').eq('shop_id', shopId).order('sort_order'),
      admin
        .from('products')
        .select('*')
        .eq('shop_id', shopId)
        .eq('is_archived', false)
        .order('sort_order'),
      admin
        .from('product_price_history')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false })
        .limit(50),
      admin.from('qr_codes').select('*').eq('shop_id', shopId).order('created_at', { ascending: false }),
      admin.from('coupons').select('*').eq('shop_id', shopId).order('created_at', { ascending: false }),
      admin
        .from('orders')
        .select('*, order_items(*), payments(*)')
        .eq('shop_id', shopId)
        .order('placed_at', { ascending: false })
        .limit(100),
      admin
        .from('customers')
        .select('*')
        .eq('shop_id', shopId)
        .order('last_order_at', { ascending: false })
        .limit(100),
      admin
        .from('notification_logs')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    return NextResponse.json({
      adminUser,
      shop: shopRes.data,
      settings: settingsRes.data,
      deliverySettings: deliveryRes.data,
      deliveryAreas: areasRes.data ?? [],
      categories: categoriesRes.data ?? [],
      products: productsRes.data ?? [],
      priceHistory: priceHistoryRes.data ?? [],
      qrCodes: qrRes.data ?? [],
      coupons: couponsRes.data ?? [],
      orders: ordersRes.data ?? [],
      customers: customersRes.data ?? [],
      notificationLogs: notificationsRes.data ?? [],
      integrations: {
        razorpayEnvConfigured: isRazorpayConfigured(),
        whatsappEnvConfigured: isWhatsAppConfigured(),
      },
    });
  });
}
