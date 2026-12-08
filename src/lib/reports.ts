import type { Order, OrderItem, QrCode } from '@/types/database';

export interface OrderWithItems extends Order {
  order_items?: OrderItem[];
}

export interface SalesSummary {
  totalOrders: number;
  completedOrders: number;
  cancelledOrRejectedOrders: number;
  grossSalesPaise: number;
  totalDiscountPaise: number;
  totalDeliveryFeePaise: number;
  pendingPaymentPaise: number;
  paidAmountPaise: number;
  pickupCount: number;
  pickupSalesPaise: number;
  deliveryCount: number;
  deliverySalesPaise: number;
  cashCount: number;
  cashSalesPaise: number;
  upiCount: number;
  upiSalesPaise: number;
}

export interface ProductSalesRow {
  productName: string;
  unit: string;
  quantitySold: number;
  revenuePaise: number;
}

export interface QrSourceRow {
  sourceChannel: string;
  qrLabel: string;
  ordersCount: number;
  revenuePaise: number;
  scanCount: number;
}

export interface CustomerSalesRow {
  customerId: string;
  customerName: string;
  customerPhone: string;
  ordersCount: number;
  totalSpentPaise: number;
}

export function buildSalesReport(orders: OrderWithItems[], qrCodes: QrCode[] = []) {
  const summary: SalesSummary = {
    totalOrders: orders.length,
    completedOrders: 0,
    cancelledOrRejectedOrders: 0,
    grossSalesPaise: 0,
    totalDiscountPaise: 0,
    totalDeliveryFeePaise: 0,
    pendingPaymentPaise: 0,
    paidAmountPaise: 0,
    pickupCount: 0,
    pickupSalesPaise: 0,
    deliveryCount: 0,
    deliverySalesPaise: 0,
    cashCount: 0,
    cashSalesPaise: 0,
    upiCount: 0,
    upiSalesPaise: 0,
  };

  const productMap = new Map<string, ProductSalesRow>();
  const customerMap = new Map<string, CustomerSalesRow>();
  const qrMap = new Map<string, QrCode>(qrCodes.map((q) => [q.id, q]));
  const sourceMap = new Map<string, QrSourceRow>();
  const cancelledOrders: Array<{
    orderNumber: string;
    customerName: string;
    status: string;
    reason: string;
    totalPaise: number;
    placedAt: string;
  }> = [];

  for (const order of orders) {
    const isCancelled = order.order_status === 'cancelled' || order.order_status === 'rejected';
    if (isCancelled) {
      summary.cancelledOrRejectedOrders += 1;
      cancelledOrders.push({
        orderNumber: order.order_number,
        customerName: order.customer_name,
        status: order.order_status,
        reason: order.rejection_reason || 'Cancelled',
        totalPaise: order.total_paise,
        placedAt: order.placed_at,
      });
      continue;
    }

    if (order.order_status === 'completed') {
      summary.completedOrders += 1;
    }

    summary.grossSalesPaise += order.total_paise;
    summary.totalDiscountPaise += order.discount_paise;
    summary.totalDeliveryFeePaise += order.delivery_fee_paise;

    if (order.payment_status === 'paid') {
      summary.paidAmountPaise += order.total_paise;
    } else {
      summary.pendingPaymentPaise += order.total_paise;
    }

    if (order.fulfilment_type === 'pickup') {
      summary.pickupCount += 1;
      summary.pickupSalesPaise += order.total_paise;
    } else {
      summary.deliveryCount += 1;
      summary.deliverySalesPaise += order.total_paise;
    }

    if (order.payment_method === 'cash') {
      summary.cashCount += 1;
      summary.cashSalesPaise += order.total_paise;
    } else {
      summary.upiCount += 1;
      summary.upiSalesPaise += order.total_paise;
    }

    for (const item of order.order_items ?? []) {
      const key = `${item.product_name_snapshot}::${item.unit_snapshot}`;
      const existing = productMap.get(key) ?? {
        productName: item.product_name_snapshot,
        unit: item.unit_snapshot,
        quantitySold: 0,
        revenuePaise: 0,
      };
      existing.quantitySold += item.quantity;
      existing.revenuePaise += item.line_total_paise;
      productMap.set(key, existing);
    }

    const cust = customerMap.get(order.customer_id) ?? {
      customerId: order.customer_id,
      customerName: order.customer_name,
      customerPhone: order.customer_phone,
      ordersCount: 0,
      totalSpentPaise: 0,
    };
    cust.ordersCount += 1;
    cust.totalSpentPaise += order.total_paise;
    customerMap.set(order.customer_id, cust);

    const qr = order.qr_code_id ? qrMap.get(order.qr_code_id) : undefined;
    const srcKey = qr ? qr.id : order.source_channel;
    const srcRow = sourceMap.get(srcKey) ?? {
      sourceChannel: order.source_channel,
      qrLabel: qr ? qr.label : order.source_channel === 'direct' ? 'Direct Link' : order.source_channel,
      ordersCount: 0,
      revenuePaise: 0,
      scanCount: qr ? qr.scan_count : 0,
    };
    srcRow.ordersCount += 1;
    srcRow.revenuePaise += order.total_paise;
    sourceMap.set(srcKey, srcRow);
  }

  return {
    summary,
    productSales: [...productMap.values()].sort((a, b) => b.revenuePaise - a.revenuePaise),
    customerSales: [...customerMap.values()].sort((a, b) => b.totalSpentPaise - a.totalSpentPaise),
    qrSourceSales: [...sourceMap.values()].sort((a, b) => b.ordersCount - a.ordersCount),
    cancelledOrders,
  };
}
