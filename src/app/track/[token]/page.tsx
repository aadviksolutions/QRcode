'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  MessageCircle,
  Phone,
  RefreshCw,
  XCircle,
  ArrowLeft,
} from 'lucide-react';
import { formatISTDateTime, formatPaiseToINR } from '@/lib/format';
import type { Order, OrderItem, OrderStatus, Shop } from '@/types/database';

interface TrackingPayload {
  order: Order;
  items: OrderItem[];
  statusHistory: Array<{ id: string; status: OrderStatus; note: string | null; created_at: string }>;
  shop: Pick<Shop, 'id' | 'name' | 'slug' | 'logo_url' | 'contact_phone' | 'whatsapp_phone' | 'address' | 'opening_hours'>;
  deliveryInfo?: {
    estimated_prep_minutes: number;
    estimated_delivery_minutes: number;
    pickup_instructions: string | null;
  } | null;
}

const TIMELINE_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'placed', label: 'Order Placed' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready / Out for Delivery' },
  { key: 'completed', label: 'Completed' },
];

function getStepIndex(status: OrderStatus): number {
  if (status === 'placed') return 0;
  if (status === 'accepted') return 1;
  if (status === 'preparing') return 2;
  if (status === 'ready' || status === 'out_for_delivery') return 3;
  if (status === 'completed') return 4;
  return -1;
}

function TrackOrderInner() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [data, setData] = useState<TrackingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTracking = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(token)}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Order not found.');
      } else {
        setData(json);
        setError(null);
      }
    } catch {
      setError('Could not load order status.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      void fetchTracking();
    }, 0);
    const timer = setInterval(fetchTracking, 15000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
    };
  }, [fetchTracking]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4 text-sm text-slate-500">
        Loading order status...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <XCircle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Order Not Found</h1>
          <p className="mt-1 text-sm text-slate-600">
            {error || 'This tracking link is invalid or expired.'}
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Go to Shop
          </Link>
        </div>
      </div>
    );
  }

  const { order, items, statusHistory, shop, deliveryInfo } = data;
  const isTerminalNegative =
    order.order_status === 'rejected' || order.order_status === 'cancelled';
  const currentStep = getStepIndex(order.order_status);
  const waDigits = (shop.whatsapp_phone || shop.contact_phone).replace(/\D/g, '');

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href={`/?shop=${encodeURIComponent(shop.slug)}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          {shop.name}
        </Link>
        <button
          type="button"
          onClick={fetchTracking}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Order Number
            </p>
            <h1 className="text-xl font-bold text-slate-900">{order.order_number}</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Placed {formatISTDateTime(order.placed_at)}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${
              isTerminalNegative
                ? 'bg-red-100 text-red-700'
                : order.order_status === 'completed'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
            }`}
          >
            {order.order_status.replace(/_/g, ' ')}
          </span>
        </div>

        {/* Rejected / Cancelled Banner */}
        {isTerminalNegative ? (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
            <p className="font-semibold capitalize">Order {order.order_status}</p>
            {order.rejection_reason && (
              <p className="mt-1 text-xs">Reason: {order.rejection_reason}</p>
            )}
          </div>
        ) : (
          /* Visual Progress Timeline */
          <div className="mt-6 space-y-4">
            {TIMELINE_STEPS.map((step, idx) => {
              const reached = idx <= currentStep;
              const label =
                idx === 3
                  ? order.fulfilment_type === 'delivery'
                    ? 'Out for Delivery'
                    : 'Ready for Pickup'
                  : step.label;
              return (
                <div key={step.key} className="flex items-center gap-3">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                      reached
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white text-slate-400'
                    }`}
                  >
                    {reached ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <div className="flex-1">
                    <p
                      className={`text-sm font-semibold ${
                        reached ? 'text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      {label}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ETA / Pickup Info */}
        {!isTerminalNegative && deliveryInfo && (
          <div className="mt-5 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
            {order.fulfilment_type === 'delivery' ? (
              <p>
                Estimated delivery time: <strong>{deliveryInfo.estimated_delivery_minutes} mins</strong>
              </p>
            ) : (
              <>
                <p>
                  Estimated preparation: <strong>{deliveryInfo.estimated_prep_minutes} mins</strong>
                </p>
                <p className="mt-1 text-emerald-800">
                  Pickup at: {shop.address}
                </p>
              </>
            )}
          </div>
        )}

        {/* Status History Log */}
        {statusHistory.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Status Updates
            </h2>
            <ul className="mt-2 space-y-2 text-xs">
              {statusHistory.map((h) => (
                <li key={h.id} className="flex justify-between gap-2 text-slate-600">
                  <span>
                    <strong className="capitalize text-slate-800">
                      {h.status.replace(/_/g, ' ')}
                    </strong>
                    {h.note ? ` — ${h.note}` : ''}
                  </span>
                  <span className="shrink-0 text-slate-400">{formatISTDateTime(h.created_at)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Items & Total */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Items ({items.length})
          </h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {items.map((item) => (
              <li key={item.id} className="flex justify-between py-2">
                <span className="text-slate-800">
                  {item.product_name_snapshot} ({item.quantity} × {item.unit_snapshot})
                </span>
                <span className="font-semibold text-slate-900">
                  {formatPaiseToINR(item.line_total_paise)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-slate-200 pt-2.5 text-base font-bold text-slate-900">
            <span>Total ({order.payment_method.toUpperCase()} • {order.payment_status})</span>
            <span>{formatPaiseToINR(order.total_paise)}</span>
          </div>
        </div>

        {/* Contact Shop */}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {shop.contact_phone && (
            <a
              href={`tel:${shop.contact_phone}`}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Phone className="h-3.5 w-3.5" />
              Call Shop
            </a>
          )}
          {waDigits && (
            <a
              href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                `Hello ${shop.name}, checking on order ${order.order_number}.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp Shop
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-4 text-sm text-slate-500">
          Loading order status...
        </div>
      }
    >
      <TrackOrderInner />
    </Suspense>
  );
}
