'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, RotateCcw, AlertCircle } from 'lucide-react';
import { formatISTDateTime, formatPaiseToINR } from '@/lib/format';

interface RepeatItem {
  id: string;
  product_id: string | null;
  product_name_snapshot: string;
  unit_snapshot: string;
  unit_price_paise_snapshot: number;
  quantity: number;
  isAvailableNow: boolean;
  currentPricePaise: number | null;
  currentUnit: string;
}

interface PreviousOrder {
  id: string;
  order_number: string;
  tracking_token: string;
  fulfilment_type: string;
  order_status: string;
  total_paise: number;
  placed_at: string;
  items: RepeatItem[];
}

function MyOrdersInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<string | null>(
    token ? null : 'No customer order history link provided.'
  );
  const [customer, setCustomer] = useState<{ name: string; phone: string } | null>(null);
  const [shop, setShop] = useState<{ name: string; slug: string } | null>(null);
  const [orders, setOrders] = useState<PreviousOrder[]>([]);

  useEffect(() => {
    if (!token) return;

    fetch(`/api/customer/orders?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Unable to load your previous orders.');
        } else {
          setCustomer(json.customer);
          setShop(json.shop);
          setOrders(json.orders ?? []);
        }
      })
      .catch(() => setError('Network error while loading orders.'))
      .finally(() => setLoading(false));
  }, [token]);

  function handleRepeatOrder(order: PreviousOrder) {
    if (!shop) return;
    const availableItems = order.items
      .filter((i) => i.isAvailableNow && i.product_id)
      .map((i) => ({ productId: i.product_id!, quantity: i.quantity }));

    if (availableItems.length === 0) return;

    localStorage.setItem(`repeat_cart_${shop.slug}`, JSON.stringify(availableItems));
    router.push(`/?shop=${encodeURIComponent(shop.slug)}`);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4 text-sm text-slate-500">
        Loading your previous orders...
      </div>
    );
  }

  if (error || !shop) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Order History Unavailable</h1>
          <p className="mt-1 text-sm text-slate-600">{error}</p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Browse Vegetables
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href={`/?shop=${encodeURIComponent(shop.slug)}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {shop.name}
        </Link>
      </div>

      <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4">
        <h1 className="text-lg font-bold text-slate-900">
          {customer ? `${customer.name}'s Previous Orders` : 'Previous Orders'}
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Repeat any order using today&apos;s live vegetable prices and availability.
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          No previous orders found.
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => {
            const availableCount = ord.items.filter((i) => i.isAvailableNow).length;
            return (
              <div
                key={ord.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{ord.order_number}</p>
                    <p className="text-xs text-slate-500">{formatISTDateTime(ord.placed_at)}</p>
                  </div>
                  <Link
                    href={`/track/${ord.tracking_token}`}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Track
                  </Link>
                </div>

                <ul className="mt-3 divide-y divide-slate-100 text-xs">
                  {ord.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between py-2">
                      <div>
                        <span
                          className={
                            item.isAvailableNow
                              ? 'font-medium text-slate-800'
                              : 'text-slate-400 line-through'
                          }
                        >
                          {item.product_name_snapshot} ({item.quantity} × {item.currentUnit})
                        </span>
                        {!item.isAvailableNow && (
                          <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">
                            Unavailable today
                          </span>
                        )}
                      </div>
                      <span className="font-semibold text-slate-700">
                        {item.currentPricePaise !== null
                          ? `${formatPaiseToINR(item.currentPricePaise)} today`
                          : '—'}
                      </span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={availableCount === 0}
                  onClick={() => handleRepeatOrder(ord)}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  {availableCount > 0
                    ? `Repeat Available Items (${availableCount}) at Today's Prices`
                    : 'No Items Available Today'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function MyOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-4 text-sm text-slate-500">
          Loading...
        </div>
      }
    >
      <MyOrdersInner />
    </Suspense>
  );
}
