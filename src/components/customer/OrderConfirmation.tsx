'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  MessageCircle,
  Phone,
  BookmarkCheck,
  CreditCard,
} from 'lucide-react';
import { formatISTDateTime, formatPaiseToINR } from '@/lib/format';
import type { Order, OrderItem, Shop } from '@/types/database';

interface RazorpayOrderInfo {
  id: string;
  amount: number;
  currency: string;
  keyId: string;
}

interface Props {
  order: Order;
  items: OrderItem[];
  shop: Shop;
  customerAccessToken?: string | null;
  razorpayOrder?: RazorpayOrderInfo | null;
  onOrderAnother: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export function OrderConfirmation({
  order: initialOrder,
  items,
  shop,
  customerAccessToken,
  razorpayOrder,
  onOrderAnother,
}: Props) {
  const [order, setOrder] = useState(initialOrder);
  const [copiedTrack, setCopiedTrack] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const trackingUrl = `${origin}/track/${order.tracking_token}`;
  const repeatUrl = customerAccessToken
    ? `${origin}/my-orders?token=${encodeURIComponent(customerAccessToken)}`
    : null;

  const whatsappShopDigits = (shop.whatsapp_phone || shop.contact_phone).replace(/\D/g, '');
  const whatsappContactHref = `https://wa.me/${whatsappShopDigits}?text=${encodeURIComponent(
    `Hello ${shop.name}, regarding my order ${order.order_number} (${formatPaiseToINR(order.total_paise)}). Tracking: ${trackingUrl}`
  )}`;

  const whatsappRememberHref = repeatUrl
    ? `https://wa.me/?text=${encodeURIComponent(
        `My ${shop.name} Order History & Repeat Order Link: ${repeatUrl}`
      )}`
    : null;

  async function copyTrackingLink() {
    await navigator.clipboard.writeText(trackingUrl).catch(() => null);
    setCopiedTrack(true);
    setTimeout(() => setCopiedTrack(false), 2000);
  }

  async function launchRazorpay() {
    if (!razorpayOrder) return;
    setPaying(true);
    setPayError(null);

    try {
      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Could not load Razorpay checkout.'));
          document.body.appendChild(script);
        });
      }

      const rzp = new window.Razorpay!({
        key: razorpayOrder.keyId,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        name: shop.name,
        description: `Order ${order.order_number}`,
        order_id: razorpayOrder.id,
        prefill: {
          name: order.customer_name,
          contact: order.customer_phone,
        },
        theme: { color: '#16a34a' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const res = await fetch('/api/payments/razorpay/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: order.id,
              ...response,
            }),
          });
          if (res.ok) {
            setOrder((prev) => ({ ...prev, payment_status: 'paid' }));
          } else {
            setPayError('Payment verification failed. Please contact the shop.');
          }
          setPaying(false);
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
      });
      rzp.open();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Unable to start UPI payment.');
      setPaying(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-3 text-xl font-bold text-slate-900">Order Placed Successfully!</h1>
          <p className="mt-1 text-sm text-slate-600">
            Thank you, {order.customer_name}. Your order has been sent to {shop.name}.
          </p>
          <div className="mt-3 rounded-lg bg-emerald-50 px-4 py-2 text-center">
            <span className="text-xs font-medium uppercase tracking-wider text-emerald-700">
              Order Number
            </span>
            <p className="text-lg font-bold text-emerald-900">{order.order_number}</p>
          </div>
          <p className="mt-2 text-xs text-slate-500">{formatISTDateTime(order.placed_at)}</p>
        </div>

        {/* Pending UPI Payment Prompt */}
        {order.payment_method === 'upi' && order.payment_status !== 'paid' && razorpayOrder && (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-amber-900">Complete UPI Payment</p>
            <p className="mt-0.5 text-xs text-amber-800">
              Pay {formatPaiseToINR(order.total_paise)} securely via UPI to confirm payment.
            </p>
            {payError && <p className="mt-2 text-xs font-medium text-red-600">{payError}</p>}
            <button
              type="button"
              onClick={launchRazorpay}
              disabled={paying}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CreditCard className="h-4 w-4" />
              {paying ? 'Opening UPI...' : `Pay ${formatPaiseToINR(order.total_paise)} via UPI`}
            </button>
          </div>
        )}

        {/* Order Metadata */}
        <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
          <div>
            <span className="text-slate-500">Fulfilment</span>
            <p className="mt-0.5 font-semibold text-slate-900 capitalize">
              {order.fulfilment_type === 'delivery' ? 'Home Delivery' : 'Shop Pickup'}
            </p>
          </div>
          <div>
            <span className="text-slate-500">Order Status</span>
            <p className="mt-0.5 font-semibold text-emerald-700 capitalize">
              {order.order_status.replace(/_/g, ' ')}
            </p>
          </div>
          <div>
            <span className="text-slate-500">Payment Method</span>
            <p className="mt-0.5 font-semibold text-slate-900 uppercase">
              {order.payment_method}
            </p>
          </div>
          <div>
            <span className="text-slate-500">Payment Status</span>
            <p
              className={`mt-0.5 font-semibold capitalize ${
                order.payment_status === 'paid' ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {order.payment_status.replace(/_/g, ' ')}
            </p>
          </div>
        </div>

        {/* Items */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <h2 className="text-sm font-semibold text-slate-900">Ordered Items</h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium text-slate-800">{item.product_name_snapshot}</p>
                  <p className="text-xs text-slate-500">
                    {item.quantity} × {item.unit_snapshot} @{' '}
                    {formatPaiseToINR(item.unit_price_paise_snapshot)}
                  </p>
                </div>
                <span className="font-semibold text-slate-900">
                  {formatPaiseToINR(item.line_total_paise)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatPaiseToINR(order.subtotal_paise)}</span>
            </div>
            {order.discount_paise > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount {order.coupon_code ? `(${order.coupon_code})` : ''}</span>
                <span>-{formatPaiseToINR(order.discount_paise)}</span>
              </div>
            )}
            {order.delivery_fee_paise > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Delivery Fee</span>
                <span>{formatPaiseToINR(order.delivery_fee_paise)}</span>
              </div>
            )}
            {order.tax_paise > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span>{formatPaiseToINR(order.tax_paise)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>Total</span>
              <span>{formatPaiseToINR(order.total_paise)}</span>
            </div>
          </div>
        </div>

        {/* Tracking & Actions */}
        <div className="mt-6 space-y-2.5">
          <Link
            href={`/track/${order.tracking_token}`}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <ExternalLink className="h-4 w-4" />
            Track Live Order Status
          </Link>

          <button
            type="button"
            onClick={copyTrackingLink}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {copiedTrack ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                Tracking Link Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Shareable Tracking Link
              </>
            )}
          </button>

          {whatsappRememberHref && (
            <a
              href={whatsappRememberHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 hover:bg-emerald-100"
            >
              <BookmarkCheck className="h-4 w-4" />
              Save &ldquo;Remember My Orders&rdquo; on WhatsApp
            </a>
          )}

          {whatsappShopDigits && (
            <a
              href={whatsappContactHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              Message {shop.name} on WhatsApp
            </a>
          )}

          {shop.contact_phone && (
            <a
              href={`tel:${shop.contact_phone}`}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Phone className="h-4 w-4" />
              Call Shop ({shop.contact_phone})
            </a>
          )}

          <button
            type="button"
            onClick={onOrderAnother}
            className="mt-2 w-full py-2 text-center text-sm font-medium text-emerald-700 hover:underline"
          >
            Back to Vegetable Catalog
          </button>
        </div>
      </div>
    </div>
  );
}
