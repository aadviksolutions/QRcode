-- ============================================================================
-- QR Vegetable Ordering & Management Platform
-- Initial PostgreSQL / Supabase Schema Migration
-- Multi-shop ready, UTC timestamps, integer paise monetary values, strict RLS
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. SHOPS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  logo_url TEXT,
  contact_phone TEXT NOT NULL DEFAULT '',
  whatsapp_phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  opening_hours TEXT NOT NULL DEFAULT '7:00 AM - 9:00 PM',
  location_text TEXT DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  currency TEXT NOT NULL DEFAULT 'INR',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. ADMIN USERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  auth_user_id UUID NOT NULL UNIQUE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT 'Shop Owner',
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'manager', 'staff')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_users_shop_id ON public.admin_users(shop_id);
CREATE INDEX IF NOT EXISTS idx_admin_users_auth_user_id ON public.admin_users(auth_user_id);

-- ----------------------------------------------------------------------------
-- 3. SHOP SETTINGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shop_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL UNIQUE REFERENCES public.shops(id) ON DELETE CASCADE,
  tax_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  tax_percent_bps INTEGER NOT NULL DEFAULT 0 CHECK (tax_percent_bps >= 0 AND tax_percent_bps <= 5000),
  upi_vpa TEXT DEFAULT '',
  razorpay_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  whatsapp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  notify_admin_on_new_order BOOLEAN NOT NULL DEFAULT TRUE,
  notify_customer_on_status BOOLEAN NOT NULL DEFAULT TRUE,
  prices_last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  prices_last_updated_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. CATEGORIES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_categories_shop_order ON public.categories(shop_id, sort_order);

-- ----------------------------------------------------------------------------
-- 5. PRODUCTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', '500 gm', '250 gm', 'piece', 'bunch')),
  price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
  discount_price_paise INTEGER CHECK (discount_price_paise IS NULL OR discount_price_paise >= 0),
  min_order_qty INTEGER NOT NULL DEFAULT 1 CHECK (min_order_qty >= 1),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_seasonal BOOLEAN NOT NULL DEFAULT FALSE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  price_effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_products_shop_active ON public.products(shop_id, is_archived, is_available, sort_order);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);

-- ----------------------------------------------------------------------------
-- 6. PRODUCT PRICE HISTORY
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  old_price_paise INTEGER NOT NULL,
  new_price_paise INTEGER NOT NULL,
  old_discount_price_paise INTEGER,
  new_discount_price_paise INTEGER,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  changed_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
  changed_by_name TEXT NOT NULL DEFAULT 'Admin',
  reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_history_product ON public.product_price_history(product_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. QR CODES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('shop_qr', 'home_qr', 'campaign_qr')),
  campaign_name TEXT DEFAULT '',
  include_logo BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  scan_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_codes_shop ON public.qr_codes(shop_id, channel);

-- ----------------------------------------------------------------------------
-- 8. CUSTOMERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  total_orders INTEGER NOT NULL DEFAULT 0,
  total_spent_paise BIGINT NOT NULL DEFAULT 0,
  last_order_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_id, phone)
);

CREATE INDEX IF NOT EXISTS idx_customers_shop_phone ON public.customers(shop_id, phone);

-- ----------------------------------------------------------------------------
-- 9. CUSTOMER ACCESS TOKENS (for Repeat Previous Order without login)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_access_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_tokens_customer ON public.customer_access_tokens(customer_id);

-- ----------------------------------------------------------------------------
-- 10. DELIVERY SETTINGS & AREAS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.delivery_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL UNIQUE REFERENCES public.shops(id) ON DELETE CASCADE,
  pickup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_charge_paise INTEGER NOT NULL DEFAULT 0 CHECK (delivery_charge_paise >= 0),
  min_order_paise INTEGER NOT NULL DEFAULT 0 CHECK (min_order_paise >= 0),
  free_delivery_threshold_paise INTEGER CHECK (free_delivery_threshold_paise IS NULL OR free_delivery_threshold_paise >= 0),
  estimated_prep_minutes INTEGER NOT NULL DEFAULT 15,
  estimated_delivery_minutes INTEGER NOT NULL DEFAULT 35,
  pickup_instructions TEXT DEFAULT 'Please show your order number at the shop counter.',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.delivery_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  pincode TEXT DEFAULT '',
  custom_fee_paise INTEGER CHECK (custom_fee_paise IS NULL OR custom_fee_paise >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delivery_areas_shop ON public.delivery_areas(shop_id, is_active);

-- ----------------------------------------------------------------------------
-- 11. COUPONS & USAGE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  scope TEXT NOT NULL DEFAULT 'cart' CHECK (scope IN ('cart', 'product', 'category')),
  target_product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  target_category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  min_cart_paise INTEGER NOT NULL DEFAULT 0 CHECK (min_cart_paise >= 0),
  max_discount_paise INTEGER CHECK (max_discount_paise IS NULL OR max_discount_paise >= 0),
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  used_count INTEGER NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  show_on_home BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_id, code)
);

CREATE INDEX IF NOT EXISTS idx_coupons_shop_active ON public.coupons(shop_id, is_active);

-- ----------------------------------------------------------------------------
-- 12. ORDERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL UNIQUE,
  tracking_token TEXT NOT NULL UNIQUE,
  idempotency_key TEXT,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  qr_code_id UUID REFERENCES public.qr_codes(id) ON DELETE SET NULL,
  source_channel TEXT NOT NULL DEFAULT 'direct' CHECK (source_channel IN ('shop_qr', 'home_qr', 'campaign_qr', 'direct')),
  fulfilment_type TEXT NOT NULL CHECK (fulfilment_type IN ('pickup', 'delivery')),
  delivery_address TEXT,
  delivery_landmark TEXT,
  delivery_instructions TEXT,
  delivery_area_id UUID REFERENCES public.delivery_areas(id) ON DELETE SET NULL,
  delivery_person_name TEXT,
  delivery_notes TEXT,
  customer_notes TEXT,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded', 'partially_paid')),
  order_status TEXT NOT NULL DEFAULT 'placed' CHECK (order_status IN ('placed', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'completed', 'rejected', 'cancelled')),
  rejection_reason TEXT,
  subtotal_paise INTEGER NOT NULL CHECK (subtotal_paise >= 0),
  discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  delivery_fee_paise INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee_paise >= 0),
  tax_paise INTEGER NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
  coupon_id UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code TEXT,
  placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency ON public.orders(shop_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_shop_placed ON public.orders(shop_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(shop_id, order_status);
CREATE INDEX IF NOT EXISTS idx_orders_tracking_token ON public.orders(tracking_token);
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone ON public.orders(shop_id, customer_phone);

CREATE TABLE IF NOT EXISTS public.coupon_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  discount_paise INTEGER NOT NULL CHECK (discount_paise >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 13. ORDER ITEMS (Immutable price/product snapshots)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name_snapshot TEXT NOT NULL,
  unit_snapshot TEXT NOT NULL,
  unit_price_paise_snapshot INTEGER NOT NULL CHECK (unit_price_paise_snapshot >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total_paise INTEGER NOT NULL CHECK (line_total_paise >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

-- ----------------------------------------------------------------------------
-- 14. ORDER STATUS HISTORY
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT DEFAULT '',
  changed_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history(order_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 15. PAYMENTS & WEBHOOK EVENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('cash', 'upi')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed', 'refunded', 'partially_paid')),
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
  gateway TEXT,
  gateway_order_id TEXT,
  gateway_payment_id TEXT,
  gateway_signature TEXT,
  paid_at TIMESTAMPTZ,
  recorded_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments(order_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_gateway_payment_id ON public.payments(gateway_payment_id) WHERE gateway_payment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gateway TEXT NOT NULL,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 16. NOTIFICATION TEMPLATES & LOGS (WhatsApp Business API)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL,
  template_name TEXT NOT NULL,
  language_code TEXT NOT NULL DEFAULT 'en',
  body_preview TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_id, event_key)
);

CREATE TABLE IF NOT EXISTS public.notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  recipient_phone TEXT NOT NULL,
  recipient_role TEXT NOT NULL CHECK (recipient_role IN ('customer', 'admin')),
  template_name TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  provider_message_id TEXT,
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_shop ON public.notification_logs(shop_id, created_at DESC);

-- ============================================================================
-- HELPER FUNCTIONS & RLS POLICIES
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_shop_admin(target_shop_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users
    WHERE auth_user_id = auth.uid()
      AND shop_id = target_shop_id
      AND is_active = TRUE
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_access_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

-- Public read access ONLY for active storefront catalog & config
CREATE POLICY "Public read active shops" ON public.shops
  FOR SELECT USING (is_active = TRUE);

CREATE POLICY "Admin manage own shop" ON public.shops
  FOR ALL USING (public.is_shop_admin(id));

CREATE POLICY "Admin read own admin_users" ON public.admin_users
  FOR SELECT USING (auth_user_id = auth.uid() OR public.is_shop_admin(shop_id));

CREATE POLICY "Public read shop_settings" ON public.shop_settings
  FOR SELECT USING (TRUE);

CREATE POLICY "Admin manage shop_settings" ON public.shop_settings
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Public read active categories" ON public.categories
  FOR SELECT USING (is_active = TRUE);

CREATE POLICY "Admin manage categories" ON public.categories
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Public read active products" ON public.products
  FOR SELECT USING (is_archived = FALSE);

CREATE POLICY "Admin manage products" ON public.products
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Admin read price history" ON public.product_price_history
  FOR SELECT USING (public.is_shop_admin(shop_id));

CREATE POLICY "Admin insert price history" ON public.product_price_history
  FOR INSERT WITH CHECK (public.is_shop_admin(shop_id));

CREATE POLICY "Admin manage qr_codes" ON public.qr_codes
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Admin manage customers" ON public.customers
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Admin manage customer_tokens" ON public.customer_access_tokens
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Public read delivery_settings" ON public.delivery_settings
  FOR SELECT USING (TRUE);

CREATE POLICY "Admin manage delivery_settings" ON public.delivery_settings
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Public read active delivery_areas" ON public.delivery_areas
  FOR SELECT USING (is_active = TRUE);

CREATE POLICY "Admin manage delivery_areas" ON public.delivery_areas
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Public read active coupons" ON public.coupons
  FOR SELECT USING (is_active = TRUE AND show_on_home = TRUE);

CREATE POLICY "Admin manage coupons" ON public.coupons
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Admin read coupon_usage" ON public.coupon_usage
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.coupons c WHERE c.id = coupon_id AND public.is_shop_admin(c.shop_id)
    )
  );

CREATE POLICY "Admin manage orders" ON public.orders
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Admin read order_items" ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id AND public.is_shop_admin(o.shop_id)
    )
  );

CREATE POLICY "Admin manage order_status_history" ON public.order_status_history
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id AND public.is_shop_admin(o.shop_id)
    )
  );

CREATE POLICY "Admin manage payments" ON public.payments
  FOR ALL USING (public.is_shop_admin(shop_id));

CREATE POLICY "Admin read notification_logs" ON public.notification_logs
  FOR SELECT USING (public.is_shop_admin(shop_id));

CREATE POLICY "Admin manage notification_templates" ON public.notification_templates
  FOR ALL USING (public.is_shop_admin(shop_id));

-- ============================================================================
-- REALTIME PUBLICATION FOR ADMIN LIVE ORDER UPDATES
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
