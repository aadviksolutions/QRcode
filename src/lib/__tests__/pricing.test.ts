import { describe, expect, it } from 'vitest';
import { calculateOrderTotals } from '../pricing';
import type { Coupon, DeliverySettings, Product } from '@/types/database';

const baseProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'prod-1',
  shop_id: 'shop-1',
  category_id: 'cat-1',
  name: 'Fresh Tomato',
  slug: 'fresh-tomato',
  description: null,
  image_url: null,
  unit: 'kg',
  price_paise: 4000,
  discount_price_paise: null,
  min_order_qty: 1,
  is_available: true,
  is_seasonal: false,
  is_featured: false,
  is_archived: false,
  sort_order: 1,
  price_effective_from: '2026-01-01T00:00:00Z',
  updated_by: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

const baseDelivery: DeliverySettings = {
  id: 'del-1',
  shop_id: 'shop-1',
  pickup_enabled: true,
  delivery_enabled: true,
  delivery_charge_paise: 2000,
  min_order_paise: 10000,
  free_delivery_threshold_paise: 30000,
  estimated_prep_minutes: 15,
  estimated_delivery_minutes: 35,
  pickup_instructions: null,
  updated_at: '2026-01-01T00:00:00Z',
};

describe('calculateOrderTotals', () => {
  it('calculates pickup order using effective discount price in integer paise', () => {
    const p1 = baseProduct({ price_paise: 4000, discount_price_paise: 3500 });
    const result = calculateOrderTotals({
      requestedItems: [{ productId: p1.id, quantity: 2 }],
      productsById: new Map([[p1.id, p1]]),
      fulfilmentType: 'pickup',
      deliverySettings: baseDelivery,
      shopSettings: { tax_enabled: false, tax_percent_bps: 0 },
    });

    expect(result.valid).toBe(true);
    expect(result.subtotalPaise).toBe(7000);
    expect(result.deliveryFeePaise).toBe(0);
    expect(result.totalPaise).toBe(7000);
  });

  it('rejects out-of-stock products', () => {
    const p1 = baseProduct({ is_available: false });
    const result = calculateOrderTotals({
      requestedItems: [{ productId: p1.id, quantity: 1 }],
      productsById: new Map([[p1.id, p1]]),
      fulfilmentType: 'pickup',
      deliverySettings: baseDelivery,
      shopSettings: { tax_enabled: false, tax_percent_bps: 0 },
    });

    expect(result.valid).toBe(false);
    expect(result.error).toContain('out of stock');
  });

  it('applies delivery fee below threshold and waives it above threshold', () => {
    const p1 = baseProduct({ price_paise: 5000 });
    const below = calculateOrderTotals({
      requestedItems: [{ productId: p1.id, quantity: 3 }], // ₹150
      productsById: new Map([[p1.id, p1]]),
      fulfilmentType: 'delivery',
      deliverySettings: baseDelivery,
      shopSettings: { tax_enabled: false, tax_percent_bps: 0 },
    });
    expect(below.valid).toBe(true);
    expect(below.deliveryFeePaise).toBe(2000);
    expect(below.totalPaise).toBe(17000);

    const above = calculateOrderTotals({
      requestedItems: [{ productId: p1.id, quantity: 6 }], // ₹300
      productsById: new Map([[p1.id, p1]]),
      fulfilmentType: 'delivery',
      deliverySettings: baseDelivery,
      shopSettings: { tax_enabled: false, tax_percent_bps: 0 },
    });
    expect(above.valid).toBe(true);
    expect(above.deliveryFeePaise).toBe(0);
    expect(above.totalPaise).toBe(30000);
  });

  it('validates percentage coupon with max discount cap', () => {
    const p1 = baseProduct({ price_paise: 10000 });
    const coupon: Coupon = {
      id: 'c-1',
      shop_id: 'shop-1',
      code: 'FRESH10',
      title: '10% off up to ₹50',
      description: null,
      discount_type: 'percentage',
      discount_value: 10,
      scope: 'cart',
      target_product_id: null,
      target_category_id: null,
      min_cart_paise: 20000,
      max_discount_paise: 5000,
      usage_limit: null,
      used_count: 0,
      starts_at: null,
      ends_at: null,
      is_active: true,
      show_on_home: true,
      created_at: '2026-01-01T00:00:00Z',
    };

    const result = calculateOrderTotals({
      requestedItems: [{ productId: p1.id, quantity: 6 }], // ₹600 -> 10% = ₹60 capped at ₹50
      productsById: new Map([[p1.id, p1]]),
      fulfilmentType: 'pickup',
      deliverySettings: baseDelivery,
      shopSettings: { tax_enabled: false, tax_percent_bps: 0 },
      coupon,
    });

    expect(result.valid).toBe(true);
    expect(result.discountPaise).toBe(5000);
    expect(result.totalPaise).toBe(55000);
  });
});
