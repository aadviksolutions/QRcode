'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatPaiseToINR } from '@/lib/format';
import type { Category, Coupon, Product } from '@/types/database';

interface Props {
  coupons: Coupon[];
  products: Product[];
  categories: Category[];
  onRefresh: () => Promise<void>;
}

export function AdminCouponsTab({ coupons, products, categories, onRefresh }: Props) {
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountVal, setDiscountVal] = useState('10');
  const [scope, setScope] = useState<'cart' | 'product' | 'category'>('cart');
  const [targetProductId, setTargetProductId] = useState('');
  const [targetCategoryId, setTargetCategoryId] = useState('');
  const [minCartRupees, setMinCartRupees] = useState('100');
  const [maxDiscountRupees, setMaxDiscountRupees] = useState('50');
  const [usageLimit, setUsageLimit] = useState('');
  const [creating, setCreating] = useState(false);

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || !title.trim()) return;
    setCreating(true);
    try {
      const value =
        discountType === 'percentage'
          ? Math.min(100, Math.max(1, Math.round(Number(discountVal))))
          : Math.max(100, Math.round(Number(discountVal) * 100));

      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          title: title.trim(),
          discount_type: discountType,
          discount_value: value,
          scope,
          target_product_id: scope === 'product' && targetProductId ? targetProductId : null,
          target_category_id: scope === 'category' && targetCategoryId ? targetCategoryId : null,
          min_cart_paise: Math.max(0, Math.round(Number(minCartRupees || 0) * 100)),
          max_discount_paise: maxDiscountRupees.trim()
            ? Math.round(Number(maxDiscountRupees) * 100)
            : null,
          usage_limit: usageLimit.trim() ? Number(usageLimit) : null,
          is_active: true,
          show_on_home: true,
        }),
      });
      if (res.ok) {
        setCode('');
        setTitle('');
        await onRefresh();
      }
    } finally {
      setCreating(false);
    }
  }

  async function toggleCoupon(c: Coupon) {
    await fetch(`/api/admin/coupons/${c.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !c.is_active }),
    });
    await onRefresh();
  }

  async function deleteCoupon(id: string) {
    await fetch(`/api/admin/coupons/${id}`, { method: 'DELETE' });
    await onRefresh();
  }

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold text-slate-900">Discounts &amp; Offers</h2>

      <form
        onSubmit={createCoupon}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3"
      >
        <input
          type="text"
          required
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Coupon Code (e.g. FRESH10)"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase"
        />
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Offer Title (e.g. 10% Off Above ₹200)"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
        />

        <select
          value={discountType}
          onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'fixed')}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="percentage">Percentage (%)</option>
          <option value="fixed">Fixed Amount (₹)</option>
        </select>

        <input
          type="number"
          min="1"
          required
          value={discountVal}
          onChange={(e) => setDiscountVal(e.target.value)}
          placeholder={discountType === 'percentage' ? 'Percent (e.g. 10)' : 'Amount (₹)'}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />

        <select
          value={scope}
          onChange={(e) => setScope(e.target.value as 'cart' | 'product' | 'category')}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="cart">Entire Cart</option>
          <option value="product">Specific Vegetable</option>
          <option value="category">Specific Category</option>
        </select>

        {scope === 'product' && (
          <select
            value={targetProductId}
            onChange={(e) => setTargetProductId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-3"
          >
            <option value="">Select Vegetable</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}

        {scope === 'category' && (
          <select
            value={targetCategoryId}
            onChange={(e) => setTargetCategoryId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-3"
          >
            <option value="">Select Category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        <input
          type="number"
          min="0"
          value={minCartRupees}
          onChange={(e) => setMinCartRupees(e.target.value)}
          placeholder="Min Cart (₹)"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="number"
          min="0"
          value={maxDiscountRupees}
          onChange={(e) => setMaxDiscountRupees(e.target.value)}
          placeholder="Max Discount (₹ optional)"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="number"
          min="1"
          value={usageLimit}
          onChange={(e) => setUsageLimit(e.target.value)}
          placeholder="Usage Limit (optional)"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />

        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 sm:col-span-3"
        >
          <Plus className="h-4 w-4" />
          Create Offer / Coupon
        </button>
      </form>

      <div className="space-y-2.5">
        {coupons.map((c) => (
          <div
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-900">
                  {c.code}
                </span>
                <span className="text-sm font-bold text-slate-900">{c.title}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {c.discount_type === 'percentage'
                  ? `${c.discount_value}% off`
                  : `${formatPaiseToINR(c.discount_value)} off`}{' '}
                • Min cart {formatPaiseToINR(c.min_cart_paise)} • Used {c.used_count}
                {c.usage_limit ? `/${c.usage_limit}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleCoupon(c)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  c.is_active
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {c.is_active ? 'Active' : 'Paused'}
              </button>
              <button
                type="button"
                onClick={() => deleteCoupon(c.id)}
                className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                aria-label="Delete coupon"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
