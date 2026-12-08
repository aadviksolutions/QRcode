'use client';

import { useState } from 'react';
import { Plus, Save, Trash2, Upload, History, Edit3 } from 'lucide-react';
import { formatISTDateTime, formatPaiseToINR } from '@/lib/format';
import type { Category, Product, ProductPriceHistory, ProductUnit } from '@/types/database';

interface Props {
  categories: Category[];
  products: Product[];
  priceHistory: ProductPriceHistory[];
  onRefresh: () => Promise<void>;
}

const UNITS: ProductUnit[] = ['kg', '500 gm', '250 gm', 'piece', 'bunch'];

/**
 * Compresses an uploaded image client-side to WebP (max 800px) for fast mobile loading.
 */
async function compressImageFile(file: File): Promise<File> {
  if (typeof document === 'undefined') return file;
  const img = document.createElement('img');
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = url;
    });
    const maxDim = 800;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.82)
    );
    if (!blob) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.webp`, {
      type: 'image/webp',
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function AdminProductsTab({ categories, products, priceHistory, onRefresh }: Props) {
  const [subTab, setSubTab] = useState<'daily' | 'catalog' | 'categories' | 'history'>('daily');

  // Bulk Daily Price State (rupees string for easy typing)
  const [drafts, setDrafts] = useState<
    Record<
      string,
      { priceRupees: string; discountRupees: string; is_available: boolean; is_seasonal: boolean }
    >
  >(() => {
    const init: Record<
      string,
      { priceRupees: string; discountRupees: string; is_available: boolean; is_seasonal: boolean }
    > = {};
    for (const p of products) {
      init[p.id] = {
        priceRupees: String(p.price_paise / 100),
        discountRupees: p.discount_price_paise !== null ? String(p.discount_price_paise / 100) : '',
        is_available: p.is_available,
        is_seasonal: p.is_seasonal,
      };
    }
    return init;
  });
  const [priceReason, setPriceReason] = useState('Morning mandi price update');
  const [savingBulk, setSavingBulk] = useState(false);
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);

  // Add/Edit Product Modal
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [prodPriceRupees, setProdPriceRupees] = useState('');
  const [prodDiscountRupees, setProdDiscountRupees] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);

  // Categories
  const [newCatName, setNewCatName] = useState('');

  async function saveBulkPrices() {
    setSavingBulk(true);
    setBulkMsg(null);
    try {
      const updates = products.map((p) => {
        const d = drafts[p.id];
        const pricePaise = Math.max(0, Math.round(Number(d?.priceRupees ?? p.price_paise / 100) * 100));
        const discStr = d?.discountRupees?.trim() ?? '';
        const discountPaise = discStr ? Math.max(0, Math.round(Number(discStr) * 100)) : null;
        return {
          id: p.id,
          price_paise: pricePaise,
          discount_price_paise: discountPaise,
          is_available: d ? d.is_available : p.is_available,
          is_seasonal: d ? d.is_seasonal : p.is_seasonal,
        };
      });

      const res = await fetch('/api/admin/products/bulk-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: priceReason.trim() || 'Daily price update',
          updates,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setBulkMsg(
          `Saved ${json.updatedCount} items (${json.priceChangesLogged} price changes logged).`
        );
        await onRefresh();
      } else {
        setBulkMsg(json.error || 'Failed to save prices.');
      }
    } finally {
      setSavingBulk(false);
    }
  }

  async function handleImageUpload(file: File) {
    setUploadingImg(true);
    try {
      const compressed = await compressImageFile(file);
      const fd = new FormData();
      fd.append('file', compressed);
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const json = await res.json();
      if (res.ok && json.url) {
        setEditingProduct((prev) => ({ ...prev, image_url: json.url }));
      }
    } finally {
      setUploadingImg(false);
    }
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProduct?.name) return;

    const payload = {
      name: editingProduct.name,
      category_id: editingProduct.category_id || null,
      description: editingProduct.description || '',
      image_url: editingProduct.image_url || '',
      unit: (editingProduct.unit as ProductUnit) || 'kg',
      price_paise: Math.max(0, Math.round(Number(prodPriceRupees || 0) * 100)),
      discount_price_paise: prodDiscountRupees.trim()
        ? Math.max(0, Math.round(Number(prodDiscountRupees) * 100))
        : null,
      min_order_qty: Number(editingProduct.min_order_qty || 1),
      is_available: editingProduct.is_available ?? true,
      is_seasonal: editingProduct.is_seasonal ?? false,
      is_featured: editingProduct.is_featured ?? false,
    };

    const isEdit = Boolean(editingProduct.id);
    const res = await fetch(
      isEdit ? `/api/admin/products/${editingProduct.id}` : '/api/admin/products',
      {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );

    if (res.ok) {
      setEditingProduct(null);
      await onRefresh();
    }
  }

  async function archiveProduct(id: string) {
    await fetch(`/api/admin/products/${id}`, { method: 'DELETE' });
    await onRefresh();
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetch('/api/admin/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newCatName.trim(), sort_order: categories.length + 1 }),
    });
    if (res.ok) {
      setNewCatName('');
      await onRefresh();
    }
  }

  async function deleteCategory(id: string) {
    await fetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">Products &amp; Daily Prices</h2>
        <button
          type="button"
          onClick={() => {
            setEditingProduct({ unit: 'kg', min_order_qty: 1, is_available: true });
            setProdPriceRupees('');
            setProdDiscountRupees('');
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Add Vegetable
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'daily', label: 'Daily Price Board' },
            { id: 'catalog', label: `All Products (${products.length})` },
            { id: 'categories', label: `Categories (${categories.length})` },
            { id: 'history', label: 'Price History' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
              subTab === t.id
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'daily' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={priceReason}
              onChange={(e) => setPriceReason(e.target.value)}
              placeholder="Update note (e.g. Morning mandi rates)"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={savingBulk}
              onClick={saveBulkPrices}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingBulk ? 'Saving...' : 'Save All Daily Prices'}
            </button>
          </div>
          {bulkMsg && (
            <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              {bulkMsg}
            </p>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Vegetable</th>
                  <th className="py-2 pr-3">Unit</th>
                  <th className="py-2 pr-3">Price (₹)</th>
                  <th className="py-2 pr-3">Offer Price (₹)</th>
                  <th className="py-2 pr-3">In Stock</th>
                  <th className="py-2">Seasonal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const d = drafts[p.id] ?? {
                    priceRupees: String(p.price_paise / 100),
                    discountRupees:
                      p.discount_price_paise !== null ? String(p.discount_price_paise / 100) : '',
                    is_available: p.is_available,
                    is_seasonal: p.is_seasonal,
                  };
                  return (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{p.name}</td>
                      <td className="py-2.5 pr-3 text-slate-500">{p.unit}</td>
                      <td className="py-2.5 pr-3">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={d.priceRupees}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...d, priceRupees: e.target.value },
                            }))
                          }
                          className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                        />
                      </td>
                      <td className="py-2.5 pr-3">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          placeholder="—"
                          value={d.discountRupees}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...d, discountRupees: e.target.value },
                            }))
                          }
                          className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2.5 pr-3">
                        <input
                          type="checkbox"
                          checked={d.is_available}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...d, is_available: e.target.checked },
                            }))
                          }
                          className="h-4 w-4 accent-emerald-600"
                        />
                      </td>
                      <td className="py-2.5">
                        <input
                          type="checkbox"
                          checked={d.is_seasonal}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...d, is_seasonal: e.target.checked },
                            }))
                          }
                          className="h-4 w-4 accent-emerald-600"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'catalog' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{p.name}</p>
                <p className="text-xs text-slate-500">
                  {formatPaiseToINR(p.price_paise)} / {p.unit} •{' '}
                  {p.is_available ? 'In Stock' : 'Out of Stock'}
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(p);
                    setProdPriceRupees(String(p.price_paise / 100));
                    setProdDiscountRupees(
                      p.discount_price_paise !== null ? String(p.discount_price_paise / 100) : ''
                    );
                  }}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                  aria-label="Edit"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => archiveProduct(p.id)}
                  className="rounded-lg border border-slate-200 p-2 text-red-600 hover:bg-red-50"
                  aria-label="Archive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'categories' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <form onSubmit={addCategory} className="mb-4 flex gap-2">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
            >
              Add Category
            </button>
          </form>
          <ul className="divide-y divide-slate-100 text-sm">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2.5">
                <span className="font-semibold text-slate-800">{c.name}</span>
                <button
                  type="button"
                  onClick={() => deleteCategory(c.id)}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {subTab === 'history' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-600">
            <History className="h-4 w-4 text-emerald-600" />
            Recent Price Changes
          </div>
          {priceHistory.length === 0 ? (
            <p className="text-xs text-slate-500">No price history recorded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {priceHistory.map((h) => {
                const prod = products.find((p) => p.id === h.product_id);
                return (
                  <li key={h.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <div>
                      <span className="font-semibold text-slate-900">
                        {prod?.name || 'Product'}
                      </span>{' '}
                      <span className="text-slate-600">
                        {formatPaiseToINR(h.old_price_paise)} &rarr;{' '}
                        <strong>{formatPaiseToINR(h.new_price_paise)}</strong>
                      </span>
                      <p className="text-[11px] text-slate-500">
                        By {h.changed_by_name} • {h.reason || 'Update'}
                      </p>
                    </div>
                    <span className="text-slate-400">{formatISTDateTime(h.created_at)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Add/Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={saveProduct}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {editingProduct.id ? 'Edit Vegetable' : 'Add Vegetable'}
            </h3>
            <div className="mt-3 space-y-3 text-sm">
              <input
                type="text"
                required
                value={editingProduct.name || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                placeholder="Vegetable name"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={editingProduct.category_id || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, category_id: e.target.value || null })
                  }
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">No Category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={editingProduct.unit || 'kg'}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, unit: e.target.value as ProductUnit })
                  }
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  required
                  value={prodPriceRupees}
                  onChange={(e) => setProdPriceRupees(e.target.value)}
                  placeholder="Price (₹)"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={prodDiscountRupees}
                  onChange={(e) => setProdDiscountRupees(e.target.value)}
                  placeholder="Offer Price (₹ optional)"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <input
                type="text"
                value={editingProduct.description || ''}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, description: e.target.value })
                }
                placeholder="Short description (optional)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />

              {/* Image Upload */}
              <div className="rounded-xl border border-dashed border-slate-300 p-3 text-xs">
                <label className="flex cursor-pointer items-center justify-center gap-2 font-semibold text-emerald-700">
                  <Upload className="h-4 w-4" />
                  {uploadingImg ? 'Compressing & Uploading...' : 'Upload Vegetable Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f);
                    }}
                  />
                </label>
                {editingProduct.image_url && (
                  <p className="mt-1 truncate text-center text-[11px] text-slate-500">
                    Uploaded: {editingProduct.image_url}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={editingProduct.is_available ?? true}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, is_available: e.target.checked })
                    }
                    className="accent-emerald-600"
                  />
                  In Stock
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={editingProduct.is_seasonal ?? false}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, is_seasonal: e.target.checked })
                    }
                    className="accent-emerald-600"
                  />
                  Seasonal
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={editingProduct.is_featured ?? false}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, is_featured: e.target.checked })
                    }
                    className="accent-emerald-600"
                  />
                  Featured
                </label>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
              >
                Save Product
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
