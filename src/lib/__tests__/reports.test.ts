import { describe, expect, it } from 'vitest';
import { buildSalesReport, type OrderWithItems } from '../reports';
import type { QrCode } from '@/types/database';

describe('buildSalesReport', () => {
  it('aggregates sales, pickup vs delivery, payment methods, and QR sources accurately', () => {
    const qrCodes: QrCode[] = [
      {
        id: 'qr-1',
        shop_id: 'shop-1',
        code: 'SHOP-01',
        label: 'Main Counter',
        channel: 'shop_qr',
        campaign_name: null,
        include_logo: true,
        is_active: true,
        scan_count: 10,
        created_at: '',
        updated_at: '',
      },
    ];

    const orders: OrderWithItems[] = [
      {
        id: 'o-1',
        shop_id: 'shop-1',
        order_number: 'VG-261208-AAAA',
        tracking_token: 'tok1',
        idempotency_key: null,
        customer_id: 'c-1',
        customer_name: 'Asha',
        customer_phone: '+919876543210',
        qr_code_id: 'qr-1',
        source_channel: 'shop_qr',
        fulfilment_type: 'pickup',
        delivery_address: null,
        delivery_landmark: null,
        delivery_instructions: null,
        delivery_area_id: null,
        delivery_person_name: null,
        delivery_notes: null,
        customer_notes: null,
        payment_method: 'cash',
        payment_status: 'paid',
        order_status: 'completed',
        rejection_reason: null,
        subtotal_paise: 10000,
        discount_paise: 1000,
        delivery_fee_paise: 0,
        tax_paise: 0,
        total_paise: 9000,
        coupon_id: null,
        coupon_code: null,
        placed_at: '2026-12-08T05:00:00Z',
        updated_at: '2026-12-08T05:10:00Z',
        order_items: [
          {
            id: 'oi-1',
            order_id: 'o-1',
            product_id: 'p-1',
            product_name_snapshot: 'Tomato',
            unit_snapshot: 'kg',
            unit_price_paise_snapshot: 5000,
            quantity: 2,
            line_total_paise: 10000,
          },
        ],
      },
      {
        id: 'o-2',
        shop_id: 'shop-1',
        order_number: 'VG-261208-BBBB',
        tracking_token: 'tok2',
        idempotency_key: null,
        customer_id: 'c-2',
        customer_name: 'Ravi',
        customer_phone: '+919876543211',
        qr_code_id: null,
        source_channel: 'home_qr',
        fulfilment_type: 'delivery',
        delivery_address: 'Flat 2',
        delivery_landmark: null,
        delivery_instructions: null,
        delivery_area_id: null,
        delivery_person_name: null,
        delivery_notes: null,
        customer_notes: null,
        payment_method: 'upi',
        payment_status: 'pending',
        order_status: 'rejected',
        rejection_reason: 'Out of stock',
        subtotal_paise: 5000,
        discount_paise: 0,
        delivery_fee_paise: 2000,
        tax_paise: 0,
        total_paise: 7000,
        coupon_id: null,
        coupon_code: null,
        placed_at: '2026-12-08T06:00:00Z',
        updated_at: '2026-12-08T06:05:00Z',
        order_items: [],
      },
    ];

    const report = buildSalesReport(orders, qrCodes);
    expect(report.summary.totalOrders).toBe(2);
    expect(report.summary.completedOrders).toBe(1);
    expect(report.summary.cancelledOrRejectedOrders).toBe(1);
    expect(report.summary.grossSalesPaise).toBe(9000);
    expect(report.summary.pickupCount).toBe(1);
    expect(report.summary.deliveryCount).toBe(0);
    expect(report.productSales[0].productName).toBe('Tomato');
    expect(report.qrSourceSales[0].qrLabel).toBe('Main Counter');
    expect(report.cancelledOrders).toHaveLength(1);
  });
});
