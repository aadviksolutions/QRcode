import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { formatPaiseToINR } from '@/lib/format';
import { getAppUrl } from '@/lib/supabase/config';
import type { Order, OrderItem, OrderStatus, Shop } from '@/types/database';

export function isWhatsAppConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN
  );
}

function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export interface WhatsAppSendParams {
  shopId: string;
  orderId: string | null;
  recipientPhone: string;
  recipientRole: 'customer' | 'admin';
  templateName: string;
  languageCode?: string;
  bodyParameters: string[];
  retryCount?: number;
}

/**
 * Sends a WhatsApp Business Cloud API template message and logs the outcome.
 * If WhatsApp API credentials are not configured, records a 'skipped' log and returns cleanly.
 */
export async function sendWhatsAppTemplateMessage(
  params: WhatsAppSendParams
): Promise<{ ok: boolean; status: 'sent' | 'failed' | 'skipped'; messageId?: string; error?: string }> {
  const admin = createSupabaseAdminClient();
  const to = toWhatsAppDigits(params.recipientPhone);
  const payload = {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: params.templateName,
      language: { code: params.languageCode || 'en' },
      components: [
        {
          type: 'body',
          parameters: params.bodyParameters.map((text) => ({ type: 'text', text })),
        },
      ],
    },
  };

  if (!isWhatsAppConfigured()) {
    await admin.from('notification_logs').insert({
      shop_id: params.shopId,
      order_id: params.orderId,
      channel: 'whatsapp',
      recipient_phone: to,
      recipient_role: params.recipientRole,
      template_name: params.templateName,
      payload,
      status: 'skipped',
      error_message: 'WhatsApp Business API credentials not configured.',
      retry_count: params.retryCount ?? 0,
    });
    return { ok: true, status: 'skipped' };
  }

  const version = process.env.WHATSAPP_API_VERSION || 'v20.0';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN!;

  try {
    const res = await fetch(
      `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );

    const json = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id: string }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      const errorMsg = json?.error?.message || `HTTP ${res.status}`;
      await admin.from('notification_logs').insert({
        shop_id: params.shopId,
        order_id: params.orderId,
        channel: 'whatsapp',
        recipient_phone: to,
        recipient_role: params.recipientRole,
        template_name: params.templateName,
        payload,
        status: 'failed',
        error_message: errorMsg,
        retry_count: params.retryCount ?? 0,
      });
      return { ok: false, status: 'failed', error: errorMsg };
    }

    const messageId = json?.messages?.[0]?.id ?? null;
    await admin.from('notification_logs').insert({
      shop_id: params.shopId,
      order_id: params.orderId,
      channel: 'whatsapp',
      recipient_phone: to,
      recipient_role: params.recipientRole,
      template_name: params.templateName,
      payload,
      status: 'sent',
      provider_message_id: messageId,
      retry_count: params.retryCount ?? 0,
    });
    return { ok: true, status: 'sent', messageId: messageId ?? undefined };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'Network error';
    await admin.from('notification_logs').insert({
      shop_id: params.shopId,
      order_id: params.orderId,
      channel: 'whatsapp',
      recipient_phone: to,
      recipient_role: params.recipientRole,
      template_name: params.templateName,
      payload,
      status: 'failed',
      error_message: errorMsg,
      retry_count: params.retryCount ?? 0,
    });
    return { ok: false, status: 'failed', error: errorMsg };
  }
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  placed: 'Order Placed',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready: 'Ready for Pickup',
  out_for_delivery: 'Out for Delivery',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export async function notifyOrderStatusToCustomer(params: {
  shop: Shop;
  order: Order;
  status: OrderStatus | 'payment_received';
}) {
  const { shop, order, status } = params;
  const trackingUrl = `${getAppUrl()}/track/${order.tracking_token}`;
  const statusLabel =
    status === 'payment_received' ? 'Payment Received' : STATUS_LABELS[status];

  const templateName =
    status === 'placed'
      ? 'order_placed_customer'
      : status === 'payment_received'
        ? 'payment_received_customer'
        : 'order_status_update_customer';

  return sendWhatsAppTemplateMessage({
    shopId: shop.id,
    orderId: order.id,
    recipientPhone: order.customer_phone,
    recipientRole: 'customer',
    templateName,
    bodyParameters: [
      shop.name,
      order.order_number,
      formatPaiseToINR(order.total_paise),
      statusLabel,
      trackingUrl,
      shop.contact_phone || shop.whatsapp_phone,
    ],
  });
}

export async function notifyNewOrderToAdmin(params: {
  shop: Shop;
  order: Order;
  items: OrderItem[];
}) {
  const { shop, order, items } = params;
  if (!shop.whatsapp_phone) return { ok: true, status: 'skipped' as const };

  const itemsSummary = items
    .map((i) => `${i.product_name_snapshot} (${i.quantity}x ${i.unit_snapshot})`)
    .join(', ');

  return sendWhatsAppTemplateMessage({
    shopId: shop.id,
    orderId: order.id,
    recipientPhone: shop.whatsapp_phone,
    recipientRole: 'admin',
    templateName: 'new_order_admin_alert',
    bodyParameters: [
      order.order_number,
      order.customer_name,
      order.customer_phone,
      itemsSummary,
      formatPaiseToINR(order.total_paise),
      order.fulfilment_type === 'delivery' ? 'Home Delivery' : 'Shop Pickup',
      order.payment_method.toUpperCase(),
    ],
  });
}
