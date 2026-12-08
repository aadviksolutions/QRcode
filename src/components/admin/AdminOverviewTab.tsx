'use client';

import { useMemo, useState } from 'react';
import { formatPaiseToINR } from '@/lib/format';
import type { Order, OrderItem } from '@/types/database';

interface OrderWithItems extends Order {
  order_items?: OrderItem[];
}

interface Props {
  orders: OrderWithItems[];
  onNavigateTab: (tab: 'orders' | 'products' | 'qr' | 'reports') => void;
}

export function AdminOverviewTab({ orders, onNavigateTab }: Props) {
  const [range, setRange] = useState<'today' | '7d' | '30d'>('today');

  const filtered = useMemo(() => {
    const now = new Date();
    let cutoff: Date;
    if (range === 'today') {
      const istToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
      cutoff = new Date(`${istToday}T00:00:00+05:30`);
    } else if (range === '7d') {
      cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else {
      cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }
    return orders.filter((o) => new Date(o.placed_at) >= cutoff);
  }, [orders, range]);

  const stats = useMemo(() => {
    let salesPaise = 0;
    let pendingPaymentPaise = 0;
    const counts = {
      total: filtered.length,
      placed: 0,
      accepted: 0,
      preparing: 0,
      ready: 0,
      completed: 0,
      cancelled: 0,
      delivery: 0,
      pickup: 0,
    };
    const vegMap = new Map<string, { name: string; qty: number; revenue: number }>();

    for (const o of filtered) {
      if (o.order_status === 'placed') counts.placed++;
      else if (o.order_status === 'accepted') counts.accepted++;
      else if (o.order_status === 'preparing') counts.preparing++;
      else if (o.order_status === 'ready' || o.order_status === 'out_for_delivery') counts.ready++;
      else if (o.order_status === 'completed') counts.completed++;
      else if (o.order_status === 'cancelled' || o.order_status === 'rejected') counts.cancelled++;

      if (o.order_status !== 'cancelled' && o.order_status !== 'rejected') {
        salesPaise += o.total_paise;
        if (o.payment_status !== 'paid') pendingPaymentPaise += o.total_paise;
        if (o.fulfilment_type === 'delivery') counts.delivery++;
        else counts.pickup++;

        for (const item of o.order_items ?? []) {
          const cur = vegMap.get(item.product_name_snapshot) ?? {
            name: item.product_name_snapshot,
            qty: 0,
            revenue: 0,
          };
          cur.qty += item.quantity;
          cur.revenue += item.line_total_paise;
          vegMap.set(item.product_name_snapshot, cur);
        }
      }
    }

    const bestSelling = [...vegMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6);
    return { counts, salesPaise, pendingPaymentPaise, bestSelling };
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Shop Overview</h2>
          <p className="text-xs text-slate-500">Live summary from your actual store orders.</p>
        </div>
        <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`rounded-lg px-3 py-1.5 ${
                range === r.id ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Orders</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{stats.counts.total}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-xs font-medium text-emerald-800">Sales</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-900">
            {formatPaiseToINR(stats.salesPaise)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-xs font-medium text-amber-800">Pending Payments</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-900">
            {formatPaiseToINR(stats.pendingPaymentPaise)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Delivery / Pickup</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {stats.counts.delivery} / {stats.counts.pickup}
          </p>
        </div>
      </div>

      {/* Status Breakdown */}
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        {[
          { label: 'New', value: stats.counts.placed, cls: 'bg-blue-50 text-blue-800 border-blue-200' },
          { label: 'Accepted', value: stats.counts.accepted, cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
          { label: 'Preparing', value: stats.counts.preparing, cls: 'bg-amber-50 text-amber-800 border-amber-200' },
          { label: 'Ready/Out', value: stats.counts.ready, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
          { label: 'Completed', value: stats.counts.completed, cls: 'bg-slate-50 text-slate-800 border-slate-200' },
          { label: 'Cancelled', value: stats.counts.cancelled, cls: 'bg-red-50 text-red-800 border-red-200' },
        ].map((s) => (
          <div key={s.label} className={`rounded-xl border p-3 text-center ${s.cls}`}>
            <p className="text-[11px] font-semibold">{s.label}</p>
            <p className="mt-0.5 text-xl font-bold">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Quick Actions & Best Sellers */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-bold text-slate-900">Best-Selling Vegetables</h3>
          {stats.bestSelling.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No vegetable sales in this period yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {stats.bestSelling.map((v) => (
                <li key={v.name} className="flex items-center justify-between py-2">
                  <span className="font-medium text-slate-800">{v.name}</span>
                  <span className="text-xs text-slate-600">
                    {v.qty} sold • <strong>{formatPaiseToINR(v.revenue)}</strong>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-bold text-slate-900">Quick Navigation</h3>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-left text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              Manage Incoming Orders ({stats.counts.placed} new)
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('products')}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              Update Today&apos;s Vegetable Prices
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('qr')}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              Download Shop &amp; Home QR Codes
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              Export Sales Reports (PDF/Excel)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
