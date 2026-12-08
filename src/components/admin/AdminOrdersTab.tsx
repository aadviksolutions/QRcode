'use client';

import { useMemo, useState } from 'react';
import { MessageCircle, Printer, Check, X, Truck, IndianRupee } from 'lucide-react';
import { formatISTDateTime, formatPaiseToINR } from '@/lib/format';
import type { Order, OrderItem, OrderStatus, Shop } from '@/types/database';

interface OrderWithItems extends Order {
  order_items?: OrderItem[];
}

interface Props {
  shop: Shop;
  orders: OrderWithItems[];
  onRefresh: () => Promise<void>;
}

export function AdminOrdersTab({ shop, orders, onRefresh }: Props) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [fulfilmentFilter, setFulfilmentFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deliveryModalOrder, setDeliveryModalOrder] = useState<OrderWithItems | null>(null);
  const [deliveryPerson, setDeliveryPerson] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter === 'new' && o.order_status !== 'placed') return false;
      if (
        statusFilter === 'active' &&
        !['accepted', 'preparing', 'ready', 'out_for_delivery'].includes(o.order_status)
      )
        return false;
      if (statusFilter === 'completed' && o.order_status !== 'completed') return false;
      if (
        statusFilter === 'cancelled' &&
        !['cancelled', 'rejected'].includes(o.order_status)
      )
        return false;
      if (fulfilmentFilter !== 'all' && o.fulfilment_type !== fulfilmentFilter) return false;
      if (paymentFilter !== 'all' && o.payment_method !== paymentFilter) return false;
      return true;
    });
  }, [orders, statusFilter, fulfilmentFilter, paymentFilter]);

  async function patchOrder(orderId: string, body: Record<string, unknown>) {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  function printReceipt(order: OrderWithItems) {
    const win = window.open('', '_blank', 'width=420,height=640');
    if (!win) return;
    const itemsHtml = (order.order_items ?? [])
      .map(
        (i) =>
          `<tr><td>${i.product_name_snapshot} (${i.quantity}x ${i.unit_snapshot})</td><td style="text-align:right">${formatPaiseToINR(i.line_total_paise)}</td></tr>`
      )
      .join('');

    win.document.write(`
      <html><head><title>Receipt ${order.order_number}</title>
      <style>body{font-family:sans-serif;padding:16px;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:8px}td{padding:4px 0;border-bottom:1px dashed #ddd}</style>
      </head><body>
      <h2 style="margin:0">${shop.name}</h2>
      <p style="margin:2px 0">${shop.address}</p>
      <p style="margin:2px 0">Ph: ${shop.contact_phone}</p><hr/>
      <p><strong>Order:</strong> ${order.order_number}<br/>
      <strong>Date:</strong> ${formatISTDateTime(order.placed_at)}<br/>
      <strong>Customer:</strong> ${order.customer_name} (${order.customer_phone})<br/>
      <strong>Type:</strong> ${order.fulfilment_type.toUpperCase()} | <strong>Pay:</strong> ${order.payment_method.toUpperCase()} (${order.payment_status})</p>
      ${order.delivery_address ? `<p><strong>Address:</strong> ${order.delivery_address}</p>` : ''}
      <table>${itemsHtml}</table>
      <p style="text-align:right;font-size:15px"><strong>Total: ${formatPaiseToINR(order.total_paise)}</strong></p>
      <script>window.print();</script></body></html>
    `);
    win.document.close();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">Order Management</h2>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
          Live Updates Active
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="new">New Orders</option>
          <option value="active">Active Orders</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled / Rejected</option>
        </select>

        <select
          value={fulfilmentFilter}
          onChange={(e) => setFulfilmentFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
        >
          <option value="all">Pickup &amp; Delivery</option>
          <option value="pickup">Pickup Only</option>
          <option value="delivery">Delivery Only</option>
        </select>

        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
        >
          <option value="all">Cash &amp; UPI</option>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
        </select>
      </div>

      {/* Orders List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No orders match the selected filters.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const waDigits = order.customer_phone.replace(/\D/g, '');
            const isBusy = busyId === order.id;

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {order.order_number}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 uppercase">
                        {order.source_channel.replace('_', ' ')}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 capitalize">
                        {order.fulfilment_type}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {order.customer_name} •{' '}
                      <a href={`tel:${order.customer_phone}`} className="text-emerald-700 underline">
                        {order.customer_phone}
                      </a>
                    </p>
                    <p className="text-xs text-slate-500">{formatISTDateTime(order.placed_at)}</p>
                  </div>

                  <div className="text-right">
                    <p className="text-base font-extrabold text-slate-900">
                      {formatPaiseToINR(order.total_paise)}
                    </p>
                    <p className="text-xs font-semibold uppercase text-slate-600">
                      {order.payment_method} •{' '}
                      <span
                        className={
                          order.payment_status === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                        }
                      >
                        {order.payment_status}
                      </span>
                    </p>
                    <span className="mt-1 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 capitalize">
                      {order.order_status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>

                {order.delivery_address && (
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                    <strong>Address:</strong> {order.delivery_address}
                    {order.delivery_landmark ? ` (Landmark: ${order.delivery_landmark})` : ''}
                    {order.delivery_person_name ? ` • Assigned: ${order.delivery_person_name}` : ''}
                  </p>
                )}

                <ul className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-700">
                  {(order.order_items ?? []).map((item) => (
                    <li key={item.id} className="flex justify-between">
                      <span>
                        {item.product_name_snapshot} ({item.quantity} × {item.unit_snapshot})
                      </span>
                      <span className="font-semibold">
                        {formatPaiseToINR(item.line_total_paise)}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Admin Actions */}
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {order.order_status === 'placed' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => patchOrder(order.id, { order_status: 'accepted' })}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Check className="h-3.5 w-3.5" /> Accept
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectTargetId(order.id);
                          setRejectReason('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </>
                  )}

                  {order.order_status === 'accepted' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => patchOrder(order.id, { order_status: 'preparing' })}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                      Start Preparing
                    </button>
                  )}

                  {order.order_status === 'preparing' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        patchOrder(order.id, {
                          order_status:
                            order.fulfilment_type === 'delivery'
                              ? 'out_for_delivery'
                              : ('ready' as OrderStatus),
                        })
                      }
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      {order.fulfilment_type === 'delivery' ? 'Out for Delivery' : 'Mark Ready'}
                    </button>
                  )}

                  {(order.order_status === 'ready' ||
                    order.order_status === 'out_for_delivery') && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => patchOrder(order.id, { order_status: 'completed' })}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      Mark Completed
                    </button>
                  )}

                  {!['completed', 'cancelled', 'rejected'].includes(order.order_status) && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        patchOrder(order.id, {
                          order_status: 'cancelled',
                          status_note: 'Cancelled by admin',
                        })
                      }
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  )}

                  {order.payment_status !== 'paid' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => patchOrder(order.id, { mark_payment_paid: true })}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <IndianRupee className="h-3.5 w-3.5" /> Record Paid
                    </button>
                  )}

                  {order.fulfilment_type === 'delivery' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeliveryModalOrder(order);
                        setDeliveryPerson(order.delivery_person_name || '');
                        setDeliveryNotes(order.delivery_notes || '');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Truck className="h-3.5 w-3.5" /> Assign Delivery
                    </button>
                  )}

                  <a
                    href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                      `Hello ${order.customer_name}, update on your order ${order.order_number} from ${shop.name}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-slate-50"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </a>

                  <button
                    type="button"
                    onClick={() => printReceipt(order)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">Reject Order</h3>
            <p className="mt-1 text-xs text-slate-500">
              Provide a clear reason for the customer (e.g. item out of stock).
            </p>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection"
              className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTargetId(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim()}
                onClick={async () => {
                  const id = rejectTargetId;
                  setRejectTargetId(null);
                  await patchOrder(id, {
                    order_status: 'rejected',
                    rejection_reason: rejectReason.trim(),
                  });
                }}
                className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delivery Person Modal */}
      {deliveryModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Delivery Assignment ({deliveryModalOrder.order_number})
            </h3>
            <div className="mt-3 space-y-3">
              <input
                type="text"
                value={deliveryPerson}
                onChange={(e) => setDeliveryPerson(e.target.value)}
                placeholder="Delivery person name"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                placeholder="Delivery notes"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeliveryModalOrder(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = deliveryModalOrder.id;
                  setDeliveryModalOrder(null);
                  await patchOrder(id, {
                    delivery_person_name: deliveryPerson.trim() || null,
                    delivery_notes: deliveryNotes.trim() || null,
                  });
                }}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white"
              >
                Save Assignment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
