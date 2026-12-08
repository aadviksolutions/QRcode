-- ============================================================================
-- DEVELOPMENT / DEMO SEED DATA ONLY
-- Do NOT run in production with dummy orders; customize shop details in Admin.
-- ============================================================================

INSERT INTO public.shops (id, slug, name, contact_phone, whatsapp_phone, address, opening_hours, location_text, timezone, currency)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'fresh-greens-market',
  'Fresh Greens Vegetable Shop',
  '+919876543210',
  '+919876543210',
  'Shop 12, Main Vegetable Market, Sector 4',
  '7:00 AM - 9:00 PM',
  'Near Central Chowk',
  'Asia/Kolkata',
  'INR'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.shop_settings (shop_id, tax_enabled, tax_percent_bps, upi_vpa, razorpay_enabled, whatsapp_enabled)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  FALSE,
  0,
  '',
  FALSE,
  FALSE
)
ON CONFLICT (shop_id) DO NOTHING;

INSERT INTO public.delivery_settings (shop_id, pickup_enabled, delivery_enabled, delivery_charge_paise, min_order_paise, free_delivery_threshold_paise, estimated_prep_minutes, estimated_delivery_minutes, pickup_instructions)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  TRUE,
  TRUE,
  2000,   -- ₹20 delivery charge
  10000,  -- ₹100 min order
  30000,  -- Free delivery above ₹300
  15,
  35,
  'Show your order number at the main vegetable counter for quick pickup.'
)
ON CONFLICT (shop_id) DO NOTHING;

INSERT INTO public.delivery_areas (shop_id, name, pincode, custom_fee_paise, is_active)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Sector 1 - 5 (Local)', '110001', NULL, TRUE),
  ('11111111-1111-1111-1111-111111111111', 'Green Park Colony', '110002', 2500, TRUE)
ON CONFLICT DO NOTHING;

-- Categories
INSERT INTO public.categories (id, shop_id, name, slug, sort_order) VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111111', 'Daily Vegetables', 'daily-vegetables', 1),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111111', 'Leafy Vegetables', 'leafy-vegetables', 2),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111111', 'Root Vegetables', 'root-vegetables', 3),
  ('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111111', 'Seasonal Vegetables', 'seasonal-vegetables', 4),
  ('22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111111', 'Fruits', 'fruits', 5),
  ('22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111111', 'Other Products', 'other-products', 6)
ON CONFLICT (shop_id, slug) DO NOTHING;

-- Sample Vegetables (all prices in integer paise)
INSERT INTO public.products (shop_id, category_id, name, slug, description, unit, price_paise, discount_price_paise, min_order_qty, is_available, is_seasonal, is_featured, sort_order) VALUES
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222201', 'Fresh Tomato (Desi)', 'fresh-tomato-desi', 'Farm-fresh ripe red tomatoes', 'kg', 4000, 3500, 1, TRUE, FALSE, TRUE, 1),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222203', 'Red Onion', 'red-onion', 'Crisp Nasik red onions', 'kg', 3800, NULL, 1, TRUE, FALSE, TRUE, 2),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222203', 'Potato (New Crop)', 'potato-new-crop', 'Clean, thin-skin potatoes', 'kg', 3000, NULL, 1, TRUE, FALSE, TRUE, 3),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222202', 'Spinach (Palak)', 'spinach-palak', 'Tender green spinach bunch', 'bunch', 2000, NULL, 1, TRUE, FALSE, FALSE, 4),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222202', 'Coriander Leaves (Dhania)', 'coriander-leaves', 'Aromatic fresh coriander', 'bunch', 1500, NULL, 1, TRUE, FALSE, FALSE, 5),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222201', 'Lady Finger (Bhindi)', 'lady-finger-bhindi', 'Tender green okra', '500 gm', 3200, NULL, 1, TRUE, TRUE, FALSE, 6),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222204', 'Green Peas (Matar)', 'green-peas-matar', 'Sweet winter green peas', '500 gm', 4500, 4000, 1, TRUE, TRUE, TRUE, 7),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222203', 'Red Carrot (Gajar)', 'red-carrot-gajar', 'Juicy winter carrots', 'kg', 4200, NULL, 1, TRUE, TRUE, FALSE, 8),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222201', 'Cauliflower (Gobhi)', 'cauliflower-gobhi', 'Fresh white cauliflower head', 'piece', 3500, NULL, 1, TRUE, TRUE, FALSE, 9),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222205', 'Banana (Robusta)', 'banana-robusta', 'Naturally ripened bananas (6 pcs)', 'piece', 4800, NULL, 1, TRUE, FALSE, FALSE, 10),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222206', 'Green Chilli & Ginger Combo', 'chilli-ginger-combo', 'Essential kitchen pack', '250 gm', 2500, NULL, 1, TRUE, FALSE, FALSE, 11)
ON CONFLICT (shop_id, slug) DO NOTHING;

-- Default QR codes (Shop Counter + Home Leaflet)
INSERT INTO public.qr_codes (shop_id, code, label, channel, campaign_name, include_logo, is_active) VALUES
  ('11111111-1111-1111-1111-111111111111', 'SHOP-COUNTER-01', 'Main Shop Counter QR', 'shop_qr', 'counter-stand', TRUE, TRUE),
  ('11111111-1111-1111-1111-111111111111', 'HOME-LEAFLET-01', 'Home Delivery Pamphlet QR', 'home_qr', 'home-leaflet', TRUE, TRUE)
ON CONFLICT (code) DO NOTHING;

-- Sample Active Offer
INSERT INTO public.coupons (shop_id, code, title, description, discount_type, discount_value, scope, min_cart_paise, max_discount_paise, is_active, show_on_home)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'FRESH10',
  '10% Off Above ₹200',
  'Save 10% (up to ₹50) on fresh vegetable orders above ₹200',
  'percentage',
  10,
  'cart',
  20000,
  5000,
  TRUE,
  TRUE
)
ON CONFLICT (shop_id, code) DO NOTHING;
