'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Search,
  ShoppingBag,
  Phone,
  Clock,
  Tag,
  Plus,
  Minus,
  History,
  Leaf,
  WifiOff,
} from 'lucide-react';
import { formatISTDate, formatISTDateTime, formatPaiseToINR } from '@/lib/format';
import { getEffectiveProductPricePaise } from '@/lib/pricing';
import { CartCheckoutDrawer, type CartEntry } from './CartCheckoutDrawer';
import { OrderConfirmation } from './OrderConfirmation';
import type { Order, OrderItem, Product, StorefrontPayload } from '@/types/database';

interface Props {
  initialData: StorefrontPayload;
  initialQrCode: string | null;
}

export function StorefrontClient({ initialData, initialQrCode }: Props) {
  const { shop, settings, deliverySettings, deliveryAreas, categories, products, offers } =
    initialData;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(initialQrCode);
  const [savedCustomerToken, setSavedCustomerToken] = useState<string | null>(null);
  const isOnline = useSyncExternalStore(
    (callback) => {
      window.addEventListener('online', callback);
      window.addEventListener('offline', callback);
      return () => {
        window.removeEventListener('online', callback);
        window.removeEventListener('offline', callback);
      };
    },
    () => navigator.onLine,
    () => true
  );
  const [confirmedOrder, setConfirmedOrder] = useState<{
    order: Order;
    items: OrderItem[];
    customerAccessToken?: string | null;
    razorpayOrder?: { id: string; amount: number; currency: string; keyId: string } | null;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const timer = setTimeout(() => {
      if (initialQrCode) {
        sessionStorage.setItem(`qr_source_${shop.slug}`, initialQrCode);
        setQrCode(initialQrCode);
      } else {
        const storedQr = sessionStorage.getItem(`qr_source_${shop.slug}`);
        if (storedQr) setQrCode(storedQr);
      }

      const token = localStorage.getItem(`customer_token_${shop.slug}`);
      if (token) setSavedCustomerToken(token);

      // Hydrate repeat-order items if redirected from /my-orders
      const repeatRaw = localStorage.getItem(`repeat_cart_${shop.slug}`);
      if (repeatRaw) {
        try {
          const parsed = JSON.parse(repeatRaw) as Array<{ productId: string; quantity: number }>;
          const productMap = new Map(products.map((p) => [p.id, p]));
          const restored: CartEntry[] = [];
          for (const row of parsed) {
            const prod = productMap.get(row.productId);
            if (prod && prod.is_available && !prod.is_archived) {
              restored.push({
                product: prod,
                quantity: Math.max(prod.min_order_qty, row.quantity),
              });
            }
          }
          if (restored.length > 0) {
            setCart(restored);
            setCartOpen(true);
          }
        } catch {
          // Ignore malformed repeat payload
        } finally {
          localStorage.removeItem(`repeat_cart_${shop.slug}`);
        }
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [initialQrCode, products, shop.slug]);

  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategoryId !== 'all' && p.category_id !== selectedCategoryId) {
        return false;
      }
      if (q && !p.name.toLowerCase().includes(q) && !(p.description || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [products, selectedCategoryId, searchQuery]);

  const cartQtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of cart) {
      map.set(entry.product.id, entry.quantity);
    }
    return map;
  }, [cart]);

  const totalItems = useMemo(() => cart.reduce((s, c) => s + c.quantity, 0), [cart]);
  const subtotalPaise = useMemo(
    () =>
      cart.reduce(
        (s, c) => s + getEffectiveProductPricePaise(c.product) * c.quantity,
        0
      ),
    [cart]
  );

  function addToCart(product: Product) {
    if (!product.is_available) return;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product, quantity: Math.max(1, product.min_order_qty) }];
    });
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== productId) return c;
          const nextQty = c.quantity + delta;
          if (nextQty < c.product.min_order_qty && delta < 0) {
            return null;
          }
          return { ...c, quantity: nextQty };
        })
        .filter((c): c is CartEntry => c !== null && c.quantity > 0)
    );
  }

  function removeItem(productId: string) {
    setCart((prev) => prev.filter((c) => c.product.id !== productId));
  }

  if (confirmedOrder) {
    return (
      <OrderConfirmation
        order={confirmedOrder.order}
        items={confirmedOrder.items}
        shop={shop}
        customerAccessToken={confirmedOrder.customerAccessToken}
        razorpayOrder={confirmedOrder.razorpayOrder}
        onOrderAnother={() => {
          setConfirmedOrder(null);
          setCart([]);
          setCartOpen(false);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen pb-28">
      {/* Offline Warning */}
      {!isOnline && (
        <div className="flex items-center justify-center gap-2 bg-amber-600 px-4 py-2 text-xs font-semibold text-white">
          <WifiOff className="h-4 w-4" />
          You appear to be offline. Reconnect to place your order.
        </div>
      )}

      {/* Top Shop Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {shop.logo_url ? (
              <img
                src={shop.logo_url}
                alt={shop.name}
                className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Leaf className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg">
                {shop.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                {shop.contact_phone && (
                  <a
                    href={`tel:${shop.contact_phone}`}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                  >
                    <Phone className="h-3 w-3" />
                    {shop.contact_phone}
                  </a>
                )}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {shop.opening_hours}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {savedCustomerToken && (
              <Link
                href={`/my-orders?token=${encodeURIComponent(savedCustomerToken)}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <History className="h-4 w-4 text-emerald-600" />
                <span className="hidden sm:inline">My Orders</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>{totalItems > 0 ? totalItems : 'Cart'}</span>
            </button>
          </div>
        </div>

        {/* Daily Price Update Info */}
        <div className="border-t border-slate-100 bg-emerald-50/70 px-4 py-1.5">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
            <span className="font-medium">{formatISTDate(new Date())}</span>
            <span>
              Daily prices updated:{' '}
              <strong>{formatISTDateTime(settings.prices_last_updated_at)}</strong>
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-4">
        {/* Active Offers */}
        {offers.length > 0 && (
          <div className="mb-4 flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {offers.map((offer) => (
              <div
                key={offer.id}
                className="flex shrink-0 items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs shadow-xs"
              >
                <Tag className="h-3.5 w-3.5 text-emerald-600" />
                <div>
                  <span className="font-bold text-emerald-800">{offer.code}</span>
                  <span className="mx-1.5 text-slate-300">•</span>
                  <span className="text-slate-700">{offer.title}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search fresh vegetables (tomato, palak, onion...)"
            className="w-full rounded-xl border border-slate-200 bg-white py-3 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        {/* Category Navigation */}
        <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar pb-2">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('all')}
            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              selectedCategoryId === 'all'
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            All ({products.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                selectedCategoryId === cat.id
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Vegetable Grid */}
        {filteredProducts.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm font-semibold text-slate-700">No vegetables found</p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing your search or selecting another category.
            </p>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {filteredProducts.map((product) => {
              const qtyInCart = cartQtyByProductId.get(product.id) ?? 0;
              const sellingPrice = getEffectiveProductPricePaise(product);
              const hasDiscount = sellingPrice < product.price_paise;
              const catName = product.category_id
                ? categoryNameById.get(product.category_id)
                : null;

              return (
                <div
                  key={product.id}
                  className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-2.5 shadow-2xs transition ${
                    product.is_available
                      ? 'border-slate-200'
                      : 'border-slate-200 bg-slate-50/70 opacity-75'
                  }`}
                >
                  <div>
                    <div className="relative aspect-4/3 w-full overflow-hidden rounded-xl bg-slate-100">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-emerald-50 text-emerald-600">
                          <Leaf className="h-8 w-8 opacity-60" />
                        </div>
                      )}

                      {!product.is_available && (
                        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50">
                          <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-900">
                            Out of Stock
                          </span>
                        </div>
                      )}

                      {product.is_seasonal && product.is_available && (
                        <span className="absolute top-1.5 left-1.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Seasonal
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5">
                      {catName && (
                        <p className="truncate text-[10px] font-medium uppercase tracking-wide text-slate-400">
                          {catName}
                        </p>
                      )}
                      <h3 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900">
                        {product.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">Per {product.unit}</p>
                      {product.min_order_qty > 1 && (
                        <p className="text-[11px] text-amber-700">
                          Min qty: {product.min_order_qty}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-1.5 pt-1">
                    <div>
                      <span className="text-sm font-extrabold text-slate-900">
                        {formatPaiseToINR(sellingPrice)}
                      </span>
                      {hasDiscount && (
                        <span className="ml-1.5 text-xs text-slate-400 line-through">
                          {formatPaiseToINR(product.price_paise)}
                        </span>
                      )}
                    </div>

                    {!product.is_available ? (
                      <span className="rounded-lg bg-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-500">
                        Unavailable
                      </span>
                    ) : qtyInCart === 0 ? (
                      <button
                        type="button"
                        onClick={() => addToCart(product)}
                        className="rounded-xl border border-emerald-600 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                      >
                        + Add
                      </button>
                    ) : (
                      <div className="flex items-center gap-1 rounded-xl bg-emerald-600 px-1.5 py-1 text-white">
                        <button
                          type="button"
                          onClick={() => updateQty(product.id, -1)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-emerald-700"
                          aria-label={`Decrease ${product.name}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-4 text-center text-xs font-bold">{qtyInCart}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(product.id, 1)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-emerald-700"
                          aria-label={`Increase ${product.name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Sticky Bottom Cart Bar */}
      {totalItems > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 p-3 backdrop-blur">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {totalItems} {totalItems === 1 ? 'item' : 'items'} in cart
              </p>
              <p className="text-base font-extrabold text-slate-900">
                {formatPaiseToINR(subtotalPaise)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              <ShoppingBag className="h-4 w-4" />
              View Cart &amp; Order
            </button>
          </div>
        </div>
      )}

      {/* Cart & Checkout Drawer */}
      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        shop={shop}
        settings={settings}
        deliverySettings={deliverySettings}
        deliveryAreas={deliveryAreas}
        products={products}
        offers={offers}
        cart={cart}
        onUpdateQty={updateQty}
        onRemoveItem={removeItem}
        qrCode={qrCode}
        onOrderSuccess={(result) => {
          setCartOpen(false);
          setConfirmedOrder(result);
        }}
      />
    </div>
  );
}
