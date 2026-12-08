import type {
  Coupon,
  DeliveryArea,
  DeliverySettings,
  FulfilmentType,
  Product,
  ShopSettings,
} from '@/types/database';

export interface CartItemInput {
  productId: string;
  quantity: number;
}

export interface PricedLineItem {
  product: Product;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

export interface OrderCalculationResult {
  valid: boolean;
  error?: string;
  items: PricedLineItem[];
  subtotalPaise: number;
  discountPaise: number;
  deliveryFeePaise: number;
  taxPaise: number;
  totalPaise: number;
  appliedCoupon: Coupon | null;
}

export function getEffectiveProductPricePaise(product: Pick<Product, 'price_paise' | 'discount_price_paise'>): number {
  if (
    product.discount_price_paise !== null &&
    product.discount_price_paise !== undefined &&
    product.discount_price_paise >= 0 &&
    product.discount_price_paise < product.price_paise
  ) {
    return product.discount_price_paise;
  }
  return product.price_paise;
}

export function validateAndPriceItems(
  requestedItems: CartItemInput[],
  productsById: Map<string, Product>
): { valid: boolean; error?: string; items: PricedLineItem[]; subtotalPaise: number } {
  if (!requestedItems || requestedItems.length === 0) {
    return { valid: false, error: 'Your cart is empty.', items: [], subtotalPaise: 0 };
  }

  // Merge duplicate productIds safely
  const merged = new Map<string, number>();
  for (const item of requestedItems) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      return { valid: false, error: 'Invalid item quantity.', items: [], subtotalPaise: 0 };
    }
    merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.quantity);
  }

  const priced: PricedLineItem[] = [];
  let subtotalPaise = 0;

  for (const [productId, quantity] of merged.entries()) {
    const product = productsById.get(productId);
    if (!product || product.is_archived) {
      return {
        valid: false,
        error: 'One or more products in your cart are no longer available.',
        items: [],
        subtotalPaise: 0,
      };
    }
    if (!product.is_available) {
      return {
        valid: false,
        error: `"${product.name}" is currently out of stock.`,
        items: [],
        subtotalPaise: 0,
      };
    }
    if (quantity < product.min_order_qty) {
      return {
        valid: false,
        error: `Minimum order quantity for "${product.name}" is ${product.min_order_qty}.`,
        items: [],
        subtotalPaise: 0,
      };
    }

    const unitPricePaise = getEffectiveProductPricePaise(product);
    const lineTotalPaise = unitPricePaise * quantity;
    subtotalPaise += lineTotalPaise;
    priced.push({ product, quantity, unitPricePaise, lineTotalPaise });
  }

  return { valid: true, items: priced, subtotalPaise };
}

export function evaluateCoupon(
  coupon: Coupon | null,
  items: PricedLineItem[],
  subtotalPaise: number,
  now: Date = new Date()
): { valid: boolean; error?: string; discountPaise: number } {
  if (!coupon) {
    return { valid: true, discountPaise: 0 };
  }
  if (!coupon.is_active) {
    return { valid: false, error: 'This coupon is no longer active.', discountPaise: 0 };
  }
  if (coupon.starts_at && new Date(coupon.starts_at) > now) {
    return { valid: false, error: 'This offer has not started yet.', discountPaise: 0 };
  }
  if (coupon.ends_at && new Date(coupon.ends_at) < now) {
    return { valid: false, error: 'This coupon has expired.', discountPaise: 0 };
  }
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    return { valid: false, error: 'This coupon has reached its usage limit.', discountPaise: 0 };
  }
  if (subtotalPaise < coupon.min_cart_paise) {
    const minRupees = Math.ceil(coupon.min_cart_paise / 100);
    return {
      valid: false,
      error: `Minimum cart value of ₹${minRupees} is required for coupon ${coupon.code}.`,
      discountPaise: 0,
    };
  }

  let eligibleSubtotal = subtotalPaise;
  if (coupon.scope === 'product') {
    eligibleSubtotal = items
      .filter((i) => i.product.id === coupon.target_product_id)
      .reduce((sum, i) => sum + i.lineTotalPaise, 0);
    if (eligibleSubtotal === 0) {
      return {
        valid: false,
        error: `Coupon ${coupon.code} applies to a specific product not in your cart.`,
        discountPaise: 0,
      };
    }
  } else if (coupon.scope === 'category') {
    eligibleSubtotal = items
      .filter((i) => i.product.category_id === coupon.target_category_id)
      .reduce((sum, i) => sum + i.lineTotalPaise, 0);
    if (eligibleSubtotal === 0) {
      return {
        valid: false,
        error: `Coupon ${coupon.code} applies to a specific category not in your cart.`,
        discountPaise: 0,
      };
    }
  }

  let discountPaise = 0;
  if (coupon.discount_type === 'percentage') {
    discountPaise = Math.round((eligibleSubtotal * coupon.discount_value) / 100);
  } else {
    discountPaise = coupon.discount_value;
  }

  if (coupon.max_discount_paise !== null && coupon.max_discount_paise >= 0) {
    discountPaise = Math.min(discountPaise, coupon.max_discount_paise);
  }

  discountPaise = Math.max(0, Math.min(discountPaise, eligibleSubtotal));

  return { valid: true, discountPaise };
}

export function calculateDeliveryFeePaise(
  fulfilmentType: FulfilmentType,
  subtotalAfterDiscountPaise: number,
  deliverySettings: Pick<
    DeliverySettings,
    'delivery_charge_paise' | 'free_delivery_threshold_paise'
  >,
  deliveryArea?: Pick<DeliveryArea, 'custom_fee_paise'> | null
): number {
  if (fulfilmentType === 'pickup') return 0;

  if (
    deliverySettings.free_delivery_threshold_paise !== null &&
    deliverySettings.free_delivery_threshold_paise > 0 &&
    subtotalAfterDiscountPaise >= deliverySettings.free_delivery_threshold_paise
  ) {
    return 0;
  }

  if (deliveryArea && deliveryArea.custom_fee_paise !== null && deliveryArea.custom_fee_paise >= 0) {
    return deliveryArea.custom_fee_paise;
  }

  return Math.max(0, deliverySettings.delivery_charge_paise);
}

export function calculateOrderTotals(params: {
  requestedItems: CartItemInput[];
  productsById: Map<string, Product>;
  fulfilmentType: FulfilmentType;
  deliverySettings: DeliverySettings;
  deliveryArea?: DeliveryArea | null;
  shopSettings: Pick<ShopSettings, 'tax_enabled' | 'tax_percent_bps'>;
  coupon?: Coupon | null;
  now?: Date;
}): OrderCalculationResult {
  const {
    requestedItems,
    productsById,
    fulfilmentType,
    deliverySettings,
    deliveryArea,
    shopSettings,
    coupon = null,
    now = new Date(),
  } = params;

  if (fulfilmentType === 'pickup' && !deliverySettings.pickup_enabled) {
    return {
      valid: false,
      error: 'Shop pickup is currently disabled.',
      items: [],
      subtotalPaise: 0,
      discountPaise: 0,
      deliveryFeePaise: 0,
      taxPaise: 0,
      totalPaise: 0,
      appliedCoupon: null,
    };
  }

  if (fulfilmentType === 'delivery' && !deliverySettings.delivery_enabled) {
    return {
      valid: false,
      error: 'Home delivery is currently disabled.',
      items: [],
      subtotalPaise: 0,
      discountPaise: 0,
      deliveryFeePaise: 0,
      taxPaise: 0,
      totalPaise: 0,
      appliedCoupon: null,
    };
  }

  const itemResult = validateAndPriceItems(requestedItems, productsById);
  if (!itemResult.valid) {
    return {
      valid: false,
      error: itemResult.error,
      items: [],
      subtotalPaise: 0,
      discountPaise: 0,
      deliveryFeePaise: 0,
      taxPaise: 0,
      totalPaise: 0,
      appliedCoupon: null,
    };
  }

  if (fulfilmentType === 'delivery' && itemResult.subtotalPaise < deliverySettings.min_order_paise) {
    const minRupees = Math.ceil(deliverySettings.min_order_paise / 100);
    return {
      valid: false,
      error: `Minimum order value for home delivery is ₹${minRupees}.`,
      items: itemResult.items,
      subtotalPaise: itemResult.subtotalPaise,
      discountPaise: 0,
      deliveryFeePaise: 0,
      taxPaise: 0,
      totalPaise: itemResult.subtotalPaise,
      appliedCoupon: null,
    };
  }

  const couponResult = evaluateCoupon(coupon, itemResult.items, itemResult.subtotalPaise, now);
  if (!couponResult.valid) {
    return {
      valid: false,
      error: couponResult.error,
      items: itemResult.items,
      subtotalPaise: itemResult.subtotalPaise,
      discountPaise: 0,
      deliveryFeePaise: 0,
      taxPaise: 0,
      totalPaise: itemResult.subtotalPaise,
      appliedCoupon: null,
    };
  }

  const subtotalAfterDiscount = Math.max(0, itemResult.subtotalPaise - couponResult.discountPaise);
  const deliveryFeePaise = calculateDeliveryFeePaise(
    fulfilmentType,
    subtotalAfterDiscount,
    deliverySettings,
    deliveryArea
  );

  const taxPaise =
    shopSettings.tax_enabled && shopSettings.tax_percent_bps > 0
      ? Math.round((subtotalAfterDiscount * shopSettings.tax_percent_bps) / 10000)
      : 0;

  const totalPaise = subtotalAfterDiscount + deliveryFeePaise + taxPaise;

  return {
    valid: true,
    items: itemResult.items,
    subtotalPaise: itemResult.subtotalPaise,
    discountPaise: couponResult.discountPaise,
    deliveryFeePaise,
    taxPaise,
    totalPaise,
    appliedCoupon: coupon,
  };
}
