'use client';

import { useState } from 'react';
import { Save, Plus, Trash2 } from 'lucide-react';
import { formatISTDateTime } from '@/lib/format';
import type {
  DeliveryArea,
  DeliverySettings,
  NotificationLog,
  Shop,
  ShopSettings,
} from '@/types/database';

interface Props {
  shop: Shop;
  settings: ShopSettings;
  deliverySettings: DeliverySettings;
  deliveryAreas: DeliveryArea[];
  notificationLogs: NotificationLog[];
  integrations: { razorpayEnvConfigured: boolean; whatsappEnvConfigured: boolean };
  onRefresh: () => Promise<void>;
}

export function AdminSettingsTab({
  shop,
  settings,
  deliverySettings,
  deliveryAreas,
  notificationLogs,
  integrations,
  onRefresh,
}: Props) {
  const [name, setName] = useState(shop.name);
  const [contactPhone, setContactPhone] = useState(shop.contact_phone);
  const [whatsappPhone, setWhatsappPhone] = useState(shop.whatsapp_phone);
  const [address, setAddress] = useState(shop.address);
  const [openingHours, setOpeningHours] = useState(shop.opening_hours);

  const [pickupEnabled, setPickupEnabled] = useState(deliverySettings.pickup_enabled);
  const [deliveryEnabled, setDeliveryEnabled] = useState(deliverySettings.delivery_enabled);
  const [deliveryChargeRupees, setDeliveryChargeRupees] = useState(
    String(deliverySettings.delivery_charge_paise / 100)
  );
  const [minOrderRupees, setMinOrderRupees] = useState(
    String(deliverySettings.min_order_paise / 100)
  );
  const [freeThresholdRupees, setFreeThresholdRupees] = useState(
    deliverySettings.free_delivery_threshold_paise !== null
      ? String(deliverySettings.free_delivery_threshold_paise / 100)
      : ''
  );
  const [prepMins, setPrepMins] = useState(String(deliverySettings.estimated_prep_minutes));
  const [deliveryMins, setDeliveryMins] = useState(
    String(deliverySettings.estimated_delivery_minutes)
  );
  const [pickupInstructions, setPickupInstructions] = useState(
    deliverySettings.pickup_instructions || ''
  );

  const [razorpayEnabled, setRazorpayEnabled] = useState(settings.razorpay_enabled);
  const [whatsappEnabled, setWhatsappEnabled] = useState(settings.whatsapp_enabled);
  const [notifyAdmin, setNotifyAdmin] = useState(settings.notify_admin_on_new_order);
  const [notifyCustomer, setNotifyCustomer] = useState(settings.notify_customer_on_status);
  const [taxEnabled, setTaxEnabled] = useState(settings.tax_enabled);
  const [taxPercent, setTaxPercent] = useState(String(settings.tax_percent_bps / 100));

  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaPincode, setNewAreaPincode] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function saveAll(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shop: {
            name: name.trim(),
            contact_phone: contactPhone.trim(),
            whatsapp_phone: whatsappPhone.trim(),
            address: address.trim(),
            opening_hours: openingHours.trim(),
          },
          settings: {
            tax_enabled: taxEnabled,
            tax_percent_bps: Math.max(0, Math.round(Number(taxPercent || 0) * 100)),
            razorpay_enabled: razorpayEnabled,
            whatsapp_enabled: whatsappEnabled,
            notify_admin_on_new_order: notifyAdmin,
            notify_customer_on_status: notifyCustomer,
          },
          delivery: {
            pickup_enabled: pickupEnabled,
            delivery_enabled: deliveryEnabled,
            delivery_charge_paise: Math.max(0, Math.round(Number(deliveryChargeRupees || 0) * 100)),
            min_order_paise: Math.max(0, Math.round(Number(minOrderRupees || 0) * 100)),
            free_delivery_threshold_paise: freeThresholdRupees.trim()
              ? Math.max(0, Math.round(Number(freeThresholdRupees) * 100))
              : null,
            estimated_prep_minutes: Math.max(1, Number(prepMins || 15)),
            estimated_delivery_minutes: Math.max(1, Number(deliveryMins || 35)),
            pickup_instructions: pickupInstructions.trim(),
          },
        }),
      });
      if (res.ok) {
        setMsg('Shop & delivery settings saved.');
        await onRefresh();
      } else {
        setMsg('Failed to save settings.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function addArea() {
    if (!newAreaName.trim()) return;
    await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        newDeliveryArea: { name: newAreaName.trim(), pincode: newAreaPincode.trim() },
      }),
    });
    setNewAreaName('');
    setNewAreaPincode('');
    await onRefresh();
  }

  async function deleteArea(id: string) {
    await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deleteDeliveryAreaId: id }),
    });
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-bold text-slate-900">Shop &amp; Integration Settings</h2>

      <form onSubmit={saveAll} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
        {msg && (
          <div className="rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
            {msg}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Shop Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Opening Hours</label>
            <input
              type="text"
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Contact Phone</label>
            <input
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">WhatsApp Number</label>
            <input
              type="text"
              value={whatsappPhone}
              onChange={(e) => setWhatsappPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Shop Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <hr className="border-slate-100" />

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={pickupEnabled}
              onChange={(e) => setPickupEnabled(e.target.checked)}
              className="accent-emerald-600"
            />
            Enable Shop Pickup
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={deliveryEnabled}
              onChange={(e) => setDeliveryEnabled(e.target.checked)}
              className="accent-emerald-600"
            />
            Enable Home Delivery
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={taxEnabled}
              onChange={(e) => setTaxEnabled(e.target.checked)}
              className="accent-emerald-600"
            />
            Enable Tax ({taxPercent}%)
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Delivery Charge (₹)</label>
            <input
              type="number"
              min="0"
              value={deliveryChargeRupees}
              onChange={(e) => setDeliveryChargeRupees(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Min Delivery Order (₹)</label>
            <input
              type="number"
              min="0"
              value={minOrderRupees}
              onChange={(e) => setMinOrderRupees(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Free Delivery Above (₹)</label>
            <input
              type="number"
              min="0"
              value={freeThresholdRupees}
              onChange={(e) => setFreeThresholdRupees(e.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Prep Time (mins)</label>
            <input
              type="number"
              min="1"
              value={prepMins}
              onChange={(e) => setPrepMins(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Delivery Time (mins)</label>
            <input
              type="number"
              min="1"
              value={deliveryMins}
              onChange={(e) => setDeliveryMins(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {taxEnabled && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">Tax %</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-700">Pickup Instructions</label>
            <input
              type="text"
              value={pickupInstructions}
              onChange={(e) => setPickupInstructions(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <hr className="border-slate-100" />

        {/* Integration Toggles */}
        <div className="space-y-2 text-xs">
          <p className="font-bold text-slate-800">Payment &amp; WhatsApp Integrations</p>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={razorpayEnabled}
                onChange={(e) => setRazorpayEnabled(e.target.checked)}
                className="accent-emerald-600"
              />
              Razorpay UPI ({integrations.razorpayEnvConfigured ? 'Env Configured' : 'Env Pending'})
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={whatsappEnabled}
                onChange={(e) => setWhatsappEnabled(e.target.checked)}
                className="accent-emerald-600"
              />
              WhatsApp Business API ({integrations.whatsappEnvConfigured ? 'Env Configured' : 'Env Pending'})
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={notifyAdmin}
                onChange={(e) => setNotifyAdmin(e.target.checked)}
                className="accent-emerald-600"
              />
              Alert Admin on New Order
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={notifyCustomer}
                onChange={(e) => setNotifyCustomer(e.target.checked)}
                className="accent-emerald-600"
              />
              Notify Customer on Status Change
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save All Settings'}
        </button>
      </form>

      {/* Delivery Service Areas */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-slate-900">Delivery Service Areas</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={newAreaName}
            onChange={(e) => setNewAreaName(e.target.value)}
            placeholder="Area / Colony name"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={newAreaPincode}
            onChange={(e) => setNewAreaPincode(e.target.value)}
            placeholder="Pincode"
            className="w-28 rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={addArea}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </div>
        <ul className="mt-3 divide-y divide-slate-100 text-xs">
          {deliveryAreas.map((a) => (
            <li key={a.id} className="flex items-center justify-between py-2">
              <span>
                <strong>{a.name}</strong> {a.pincode ? `(${a.pincode})` : ''}
              </span>
              <button
                type="button"
                onClick={() => deleteArea(a.id)}
                className="text-red-600 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* WhatsApp Notification Logs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-slate-900">Recent WhatsApp Notification Logs</h3>
        {notificationLogs.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">No notifications logged yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 text-xs">
            {notificationLogs.slice(0, 15).map((log) => (
              <li key={log.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <strong className="uppercase">{log.status}</strong> • {log.template_name} &rarr;{' '}
                  {log.recipient_phone}
                  {log.error_message ? ` (${log.error_message})` : ''}
                </span>
                <span className="text-slate-400">{formatISTDateTime(log.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
