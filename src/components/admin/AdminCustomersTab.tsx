'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { formatISTDateTime, formatPaiseToINR } from '@/lib/format';
import type { Customer, Order } from '@/types/database';

interface Props {
  customers: Customer[];
  orders: Order[];
}

export function AdminCustomersTab({ customers, orders }: Props) {
  const [query, setQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [customers, query]);

  const selectedOrders = useMemo(
    () => orders.filter((o) => o.customer_id === selectedCustomerId),
    [orders, selectedCustomerId]
  );

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-slate-900">Customers ({customers.length})</h2>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search customer by name or mobile number..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              No customers found.
            </div>
          ) : (
            filtered.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCustomerId(c.id)}
                className={`w-full rounded-2xl border p-3.5 text-left transition ${
                  selectedCustomerId === c.id
                    ? 'border-emerald-600 bg-emerald-50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-slate-900">{c.name}</p>
                  <span className="text-xs font-bold text-emerald-800">
                    {formatPaiseToINR(c.total_spent_paise)}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{c.phone}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {c.total_orders} orders • Last:{' '}
                  {c.last_order_at ? formatISTDateTime(c.last_order_at) : '—'}
                </p>
              </button>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-bold text-slate-900">Customer Order History</h3>
          {!selectedCustomerId ? (
            <p className="mt-3 text-xs text-slate-500">
              Select a customer on the left to view their orders.
            </p>
          ) : selectedOrders.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No recent orders loaded.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-xs">
              {selectedOrders.map((o) => (
                <li key={o.id} className="flex justify-between py-2.5">
                  <div>
                    <p className="font-bold text-slate-900">{o.order_number}</p>
                    <p className="text-slate-500">
                      {formatISTDateTime(o.placed_at)} • {o.fulfilment_type} •{' '}
                      <span className="capitalize">{o.order_status.replace(/_/g, ' ')}</span>
                    </p>
                  </div>
                  <span className="font-bold text-slate-900">
                    {formatPaiseToINR(o.total_paise)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
