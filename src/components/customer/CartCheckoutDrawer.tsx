'use client';

import { useMemo, useState } from 'react';
import { X, Plus, Minus, Trash2, Tag, ArrowRight, ArrowLeft, ShieldCheck } from 'lucide-react';
import { formatPaiseToINR, isValidIndianPhone } from '@/lib/format';
import { calculateOrderTotals } from '@/lib/pricing';
import type {
  Coupon,
  DeliveryArea,
  DeliverySettings,
  FulfilmentType,
  Order,
  OrderItem,
  PaymentMethod,
  Product,
  Shop,
  ShopSettings,
} from '@/types/database';

export interface CartEntry {
  product: Product;
  quantity: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  shop: Shop;
  settings: Omit<ShopSettings, 'prices_last_updated_by'>;
  deliverySettings: DeliverySettings;
  deliveryAreas: DeliveryArea[];
  products: Product[];
  offers: Coupon[];
  cart: CartEntry[];
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  qrCode: string | null;
  onOrderSuccess: (result: {
    order: Order;
    items: OrderItem[];
    customerAccessToken?: string | null;
    razorpayOrder?: { id: string; amount: number; currency: string; keyId: string } | null;
  }) => void;
}

export function CartCheckoutDrawer({
  open,
  onClose,
  shop,
  settings,
  deliverySettings,
  deliveryAreas,
  products,
  offers,
  cart,
  onUpdateQty,
  onRemoveItem,
  qrCode,
  onOrderSuccess,
}: Props) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'summary'>('cart');
  const defaultFulfilment: FulfilmentType = deliverySettings.pickup_enabled
    ? 'pickup'
    : 'delivery';
  const [fulfilmentType, setFulfilmentType] = useState<FulfilmentType>(defaultFulfilment);
  const [deliveryAreaId, setDeliveryAreaId] = useState<string>(deliveryAreas[0]?.id ?? '');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryLandmark, setDeliveryLandmark] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [customerNotes, setCustomerNotes] = useState('');

  const [validating, setValidating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const selectedArea = useMemo(
    () => deliveryAreas.find((a) => a.id === deliveryAreaId) ?? null,
    [deliveryAreas, deliveryAreaId]
  );

  const totals = useMemo(() => {
    return calculateOrderTotals({
      requestedItems: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
      productsById,
      fulfilmentType,
      deliverySettings,
      deliveryArea: selectedArea,
      shopSettings: settings,
      coupon: appliedCoupon,
    });
  }, [cart, productsById, fulfilmentType, deliverySettings, selectedArea, settings, appliedCoupon]);

  if (!open) return null;

  async function handleApplyCoupon(codeOverride?: string) {
    const code = (codeOverride ?? couponInput).trim().toUpperCase();
    setCouponMessage(null);
    if (!code) {
      setAppliedCoupon(null);
      return;
    }

    const matchedLocal = offers.find((o) => o.code.toUpperCase() === code);
    if (matchedLocal) {
      const check = calculateOrderTotals({
        requestedItems: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
        productsById,
        fulfilmentType,
        deliverySettings,
        deliveryArea: selectedArea,
        shopSettings: settings,
        coupon: matchedLocal,
      });
      if (!check.valid) {
        setCouponMessage(check.error || 'Coupon cannot be applied.');
        return;
      }
      setAppliedCoupon(matchedLocal);
      setCouponInput(code);
      setCouponMessage(`Applied ${code}: saving ${formatPaiseToINR(check.discountPaise)}`);
      return;
    }

    // Validate hidden/private coupon codes on server
    setValidating(true);
    try {
      const res = await fetch('/api/cart/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopId: shop.id,
          items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
          fulfilmentType,
          deliveryAreaId: fulfilmentType === 'delivery' && deliveryAreaId ? deliveryAreaId : null,
          couponCode: code,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.valid) {
        setCouponMessage(json.error || 'Invalid coupon code.');
        setAppliedCoupon(null);
      } else if (json.appliedCoupon) {
        setAppliedCoupon({
          id: json.appliedCoupon.id,
          shop_id: shop.id,
          code: json.appliedCoupon.code,
          title: json.appliedCoupon.title,
          description: null,
          discount_type: 'fixed',
          discount_value: json.discountPaise,
          scope: 'cart',
          target_product_id: null,
          target_category_id: null,
          min_cart_paise: 0,
          max_discount_paise: null,
          usage_limit: null,
          used_count: 0,
          starts_at: null,
          ends_at: null,
          is_active: true,
          show_on_home: false,
          created_at: '',
        });
        setCouponInput(code);
        setCouponMessage(`Applied ${code}: saving ${formatPaiseToINR(json.discountPaise)}`);
      }
    } catch {
      setCouponMessage('Could not validate coupon.');
    } finally {
      setValidating(false);
    }
  }

  async function proceedToCheckout() {
    setErrorMsg(null);
    setValidating(true);
    try {
      const res = await fetch('/api/cart/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopId: shop.id,
          items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
          fulfilmentType,
          deliveryAreaId: fulfilmentType === 'delivery' && deliveryAreaId ? deliveryAreaId : null,
          couponCode: appliedCoupon?.code ?? null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.valid) {
        setErrorMsg(json.error || 'Some items or prices changed. Please review your cart.');
        return;
      }
      setStep('checkout');
    } catch {
      setErrorMsg('Network error while checking latest prices.');
    } finally {
      setValidating(false);
    }
  }

  function validateDetailsAndShowSummary(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (customerName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!isValidIndianPhone(customerPhone)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (fulfilmentType === 'delivery' && deliveryAddress.trim().length < 5) {
      setErrorMsg('Please enter your complete delivery address.');
      return;
    }
    setStep('summary');
  }

  async function handlePlaceOrder() {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopId: shop.id,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          fulfilmentType,
          deliveryAddress: fulfilmentType === 'delivery' ? deliveryAddress.trim() : null,
          deliveryLandmark: fulfilmentType === 'delivery' ? deliveryLandmark.trim() || null : null,
          deliveryInstructions:
            fulfilmentType === 'delivery' ? deliveryInstructions.trim() || null : null,
          deliveryAreaId: fulfilmentType === 'delivery' && deliveryAreaId ? deliveryAreaId : null,
          paymentMethod,
          customerNotes: customerNotes.trim() || null,
          couponCode: appliedCoupon?.code ?? null,
          qrCode,
          idempotencyKey,
          items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not place order. Please try again.');
        setSubmitting(false);
        return;
      }

      if (json.customerAccessToken && typeof window !== 'undefined') {
        localStorage.setItem(`customer_token_${shop.slug}`, json.customerAccessToken);
      }

      // Reset idempotency key for next future order
      setIdempotencyKey(
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`
      );

      onOrderSuccess(json);
    } catch {
      setErrorMsg('Network error. Please try again (your order will not be duplicated).');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
          <div className="flex items-center gap-2">
            {step !== 'cart' && (
              <button
                type="button"
                onClick={() => setStep(step === 'summary' ? 'checkout' : 'cart')}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                aria-label="Go back"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <h2 className="text-base font-bold text-slate-900">
              {step === 'cart'
                ? `Your Cart (${cart.reduce((s, c) => s + c.quantity, 0)})`
                : step === 'checkout'
                  ? 'Delivery & Contact Details'
                  : 'Confirm Your Order'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close cart"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {errorMsg && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          {cart.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <p className="text-base font-semibold text-slate-700">Your cart is empty</p>
              <p className="mt-1 text-sm text-slate-500">
                Add fresh vegetables from the catalog to start your order.
              </p>
            </div>
          ) : step === 'cart' ? (
            <div className="space-y-4">
              {/* Fulfilment Switch */}
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Order Type
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {deliverySettings.pickup_enabled && (
                    <button
                      type="button"
                      onClick={() => setFulfilmentType('pickup')}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                        fulfilmentType === 'pickup'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Shop Pickup
                    </button>
                  )}
                  {deliverySettings.delivery_enabled && (
                    <button
                      type="button"
                      onClick={() => setFulfilmentType('delivery')}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                        fulfilmentType === 'delivery'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Home Delivery
                    </button>
                  )}
                </div>
              </div>

              {/* Cart Items */}
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {cart.map((entry) => {
                  const currentProduct = productsById.get(entry.product.id) ?? entry.product;
                  const unitPrice =
                    currentProduct.discount_price_paise !== null &&
                    currentProduct.discount_price_paise < currentProduct.price_paise
                      ? currentProduct.discount_price_paise
                      : currentProduct.price_paise;
                  return (
                    <li key={entry.product.id} className="flex items-center justify-between gap-3 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {currentProduct.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatPaiseToINR(unitPrice)} / {currentProduct.unit}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-emerald-700">
                          {formatPaiseToINR(unitPrice * entry.quantity)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(entry.product.id, -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-bold text-slate-900">
                          {entry.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(entry.product.id, 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(entry.product.id)}
                          className="ml-1 rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label="Remove item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Coupon */}
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-emerald-600" />
                  <span className="text-xs font-semibold text-slate-700">Apply Offer / Coupon</span>
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter coupon code"
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm uppercase focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyCoupon()}
                    className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Apply
                  </button>
                </div>
                {couponMessage && (
                  <p className="mt-1.5 text-xs font-medium text-emerald-700">{couponMessage}</p>
                )}
              </div>

              {/* Totals Breakdown */}
              <div className="space-y-1.5 rounded-xl bg-slate-50 p-3.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatPaiseToINR(totals.subtotalPaise)}</span>
                </div>
                {totals.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>-{formatPaiseToINR(totals.discountPaise)}</span>
                  </div>
                )}
                {fulfilmentType === 'delivery' && (
                  <div className="flex justify-between text-slate-600">
                    <span>Delivery Fee</span>
                    <span>
                      {totals.deliveryFeePaise === 0
                        ? 'FREE'
                        : formatPaiseToINR(totals.deliveryFeePaise)}
                    </span>
                  </div>
                )}
                {totals.taxPaise > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax</span>
                    <span>{formatPaiseToINR(totals.taxPaise)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Grand Total</span>
                  <span>{formatPaiseToINR(totals.totalPaise)}</span>
                </div>
              </div>
            </div>
          ) : step === 'checkout' ? (
            <form id="checkout-form" onSubmit={validateDetailsAndShowSummary} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Your Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter your name"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              {fulfilmentType === 'delivery' ? (
                <>
                  {deliveryAreas.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Delivery Area
                      </label>
                      <select
                        value={deliveryAreaId}
                        onChange={(e) => setDeliveryAreaId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                      >
                        {deliveryAreas.map((area) => (
                          <option key={area.id} value={area.id}>
                            {area.name} {area.pincode ? `(${area.pincode})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Delivery Address *
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="House / Flat No., Building, Street"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Landmark (Optional)
                    </label>
                    <input
                      type="text"
                      value={deliveryLandmark}
                      onChange={(e) => setDeliveryLandmark(e.target.value)}
                      placeholder="Near temple, school, gate..."
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Delivery Instructions (Optional)
                    </label>
                    <input
                      type="text"
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                      placeholder="Call on arrival, leave at gate..."
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  <p className="font-semibold">Shop Pickup Address</p>
                  <p className="mt-0.5">{shop.address}</p>
                  {deliverySettings.pickup_instructions && (
                    <p className="mt-1 text-emerald-700">{deliverySettings.pickup_instructions}</p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Payment Method *
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold ${
                      paymentMethod === 'cash'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    {fulfilmentType === 'pickup' ? 'Cash on Pickup' : 'Cash on Delivery'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('upi')}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold ${
                      paymentMethod === 'upi'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    UPI Payment
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Order Notes (Optional)
                </label>
                <input
                  type="text"
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  placeholder="Any preference (e.g. ripe tomatoes)"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </form>
          ) : (
            /* Final Order Summary */
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
                <p className="font-semibold text-slate-900">{customerName}</p>
                <p className="text-slate-600">{customerPhone}</p>
                <p className="mt-1 text-xs font-medium text-emerald-700">
                  {fulfilmentType === 'delivery'
                    ? `Home Delivery: ${deliveryAddress}${deliveryLandmark ? ` (${deliveryLandmark})` : ''}`
                    : `Shop Pickup: ${shop.address}`}
                </p>
                <p className="mt-1 text-xs text-slate-600 uppercase">
                  Payment: {paymentMethod}
                </p>
              </div>

              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
                {totals.items.map((item) => (
                  <li key={item.product.id} className="flex justify-between px-3.5 py-2.5">
                    <span className="text-slate-800">
                      {item.product.name} ({item.quantity} × {item.product.unit})
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatPaiseToINR(item.lineTotalPaise)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="space-y-1.5 rounded-xl bg-slate-50 p-3.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatPaiseToINR(totals.subtotalPaise)}</span>
                </div>
                {totals.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>-{formatPaiseToINR(totals.discountPaise)}</span>
                  </div>
                )}
                {totals.deliveryFeePaise > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Delivery Fee</span>
                    <span>{formatPaiseToINR(totals.deliveryFeePaise)}</span>
                  </div>
                )}
                {totals.taxPaise > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax</span>
                    <span>{formatPaiseToINR(totals.taxPaise)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Total Payable</span>
                  <span>{formatPaiseToINR(totals.totalPaise)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Prices & availability verified directly with {shop.name}.</span>
              </div>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {cart.length > 0 && (
          <div className="border-t border-slate-200 bg-white p-4">
            {step === 'cart' ? (
              <button
                type="button"
                disabled={!totals.valid || validating}
                onClick={proceedToCheckout}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {validating ? 'Checking latest prices...' : 'Proceed to Checkout'}
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : step === 'checkout' ? (
              <button
                type="submit"
                form="checkout-form"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-700"
              >
                Review Order Summary
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handlePlaceOrder}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting
                  ? 'Placing Order...'
                  : `Place Order • ${formatPaiseToINR(totals.totalPaise)}`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
