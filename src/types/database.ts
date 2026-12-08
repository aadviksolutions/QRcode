export type ProductUnit = 'kg' | '500 gm' | '250 gm' | 'piece' | 'bunch';

export type OrderSourceChannel = 'shop_qr' | 'home_qr' | 'campaign_qr' | 'direct';

export type FulfilmentType = 'pickup' | 'delivery';

export type PaymentMethod = 'cash' | 'upi';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'partially_paid';

export type OrderStatus =
  | 'placed'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'out_for_delivery'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export type AdminRole = 'owner' | 'manager' | 'staff';

export interface Shop {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  contact_phone: string;
  whatsapp_phone: string;
  address: string;
  opening_hours: string;
  location_text: string | null;
  timezone: string;
  currency: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ShopSettings {
  id: string;
  shop_id: string;
  tax_enabled: boolean;
  tax_percent_bps: number;
  upi_vpa: string | null;
  razorpay_enabled: boolean;
  whatsapp_enabled: boolean;
  notify_admin_on_new_order: boolean;
  notify_customer_on_status: boolean;
  prices_last_updated_at: string;
  prices_last_updated_by: string | null;
  updated_at: string;
}

export interface AdminUser {
  id: string;
  shop_id: string;
  auth_user_id: string;
  email: string;
  full_name: string;
  role: AdminRole;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  shop_id: string;
  name: string;
  slug: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  shop_id: string;
  category_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  unit: ProductUnit;
  price_paise: number;
  discount_price_paise: number | null;
  min_order_qty: number;
  is_available: boolean;
  is_seasonal: boolean;
  is_featured: boolean;
  is_archived: boolean;
  sort_order: number;
  price_effective_from: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductPriceHistory {
  id: string;
  shop_id: string;
  product_id: string;
  old_price_paise: number;
  new_price_paise: number;
  old_discount_price_paise: number | null;
  new_discount_price_paise: number | null;
  effective_from: string;
  changed_by: string | null;
  changed_by_name: string;
  reason: string | null;
  created_at: string;
}

export interface QrCode {
  id: string;
  shop_id: string;
  code: string;
  label: string;
  channel: 'shop_qr' | 'home_qr' | 'campaign_qr';
  campaign_name: string | null;
  include_logo: boolean;
  is_active: boolean;
  scan_count: number;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  shop_id: string;
  name: string;
  phone: string;
  total_orders: number;
  total_spent_paise: number;
  last_order_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeliverySettings {
  id: string;
  shop_id: string;
  pickup_enabled: boolean;
  delivery_enabled: boolean;
  delivery_charge_paise: number;
  min_order_paise: number;
  free_delivery_threshold_paise: number | null;
  estimated_prep_minutes: number;
  estimated_delivery_minutes: number;
  pickup_instructions: string | null;
  updated_at: string;
}

export interface DeliveryArea {
  id: string;
  shop_id: string;
  name: string;
  pincode: string | null;
  custom_fee_paise: number | null;
  is_active: boolean;
  created_at: string;
}

export interface Coupon {
  id: string;
  shop_id: string;
  code: string;
  title: string;
  description: string | null;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  scope: 'cart' | 'product' | 'category';
  target_product_id: string | null;
  target_category_id: string | null;
  min_cart_paise: number;
  max_discount_paise: number | null;
  usage_limit: number | null;
  used_count: number;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  show_on_home: boolean;
  created_at: string;
}

export interface Order {
  id: string;
  shop_id: string;
  order_number: string;
  tracking_token: string;
  idempotency_key: string | null;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  qr_code_id: string | null;
  source_channel: OrderSourceChannel;
  fulfilment_type: FulfilmentType;
  delivery_address: string | null;
  delivery_landmark: string | null;
  delivery_instructions: string | null;
  delivery_area_id: string | null;
  delivery_person_name: string | null;
  delivery_notes: string | null;
  customer_notes: string | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  rejection_reason: string | null;
  subtotal_paise: number;
  discount_paise: number;
  delivery_fee_paise: number;
  tax_paise: number;
  total_paise: number;
  coupon_id: string | null;
  coupon_code: string | null;
  placed_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  unit_snapshot: string;
  unit_price_paise_snapshot: number;
  quantity: number;
  line_total_paise: number;
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  status: OrderStatus;
  note: string | null;
  changed_by: string | null;
  created_at: string;
}

export interface Payment {
  id: string;
  shop_id: string;
  order_id: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amount_paise: number;
  gateway: string | null;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  gateway_signature: string | null;
  paid_at: string | null;
  recorded_by: string | null;
  notes: string | null;
  created_at: string;
}

export interface NotificationLog {
  id: string;
  shop_id: string;
  order_id: string | null;
  channel: 'whatsapp';
  recipient_phone: string;
  recipient_role: 'customer' | 'admin';
  template_name: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'sent' | 'failed' | 'skipped';
  provider_message_id: string | null;
  error_message: string | null;
  retry_count: number;
  created_at: string;
}

export interface StorefrontPayload {
  shop: Shop;
  settings: Omit<ShopSettings, 'prices_last_updated_by'>;
  deliverySettings: DeliverySettings;
  deliveryAreas: DeliveryArea[];
  categories: Category[];
  products: Product[];
  offers: Coupon[];
}
