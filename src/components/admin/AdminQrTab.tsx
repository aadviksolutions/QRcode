'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, FileText, Plus, RefreshCw, Power } from 'lucide-react';
import type { Order, QrCode, Shop } from '@/types/database';

interface Props {
  shop: Shop;
  qrCodes: QrCode[];
  orders: Order[];
  onRefresh: () => Promise<void>;
}

export function AdminQrTab({ shop, qrCodes, orders, onRefresh }: Props) {
  const [label, setLabel] = useState('');
  const [channel, setChannel] = useState<'shop_qr' | 'home_qr' | 'campaign_qr'>('shop_qr');
  const [campaignName, setCampaignName] = useState('');
  const [includeLogo, setIncludeLogo] = useState(true);
  const [creating, setCreating] = useState(false);
  const [previews, setPreviews] = useState<Record<string, string>>({});

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  useEffect(() => {
    let cancelled = false;
    async function renderAll() {
      const next: Record<string, string> = {};
      for (const qr of qrCodes) {
        const targetUrl = `${origin}/?shop=${encodeURIComponent(shop.slug)}&qr=${encodeURIComponent(qr.code)}`;
        const dataUrl = await QRCode.toDataURL(targetUrl, {
          width: 360,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
          errorCorrectionLevel: 'H',
        });
        next[qr.id] = dataUrl;
      }
      if (!cancelled) setPreviews(next);
    }
    renderAll();
    return () => {
      cancelled = true;
    };
  }, [qrCodes, shop.slug, origin]);

  async function createQr(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/admin/qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: label.trim(),
          channel,
          campaign_name: campaignName.trim() || null,
          include_logo: includeLogo,
        }),
      });
      if (res.ok) {
        setLabel('');
        setCampaignName('');
        await onRefresh();
      }
    } finally {
      setCreating(false);
    }
  }

  async function toggleActive(qr: QrCode) {
    await fetch(`/api/admin/qr/${qr.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !qr.is_active }),
    });
    await onRefresh();
  }

  async function regenerateQr(qr: QrCode) {
    await fetch(`/api/admin/qr/${qr.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ regenerate: true }),
    });
    await onRefresh();
  }

  function downloadPng(qr: QrCode) {
    const dataUrl = previews[qr.id];
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${qr.code}.png`;
    a.click();
  }

  function downloadPrintPdf(qr: QrCode) {
    const dataUrl = previews[qr.id];
    if (!dataUrl) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(22);
    doc.text(shop.name, 105, 30, { align: 'center' });
    doc.setFontSize(13);
    doc.text(qr.label, 105, 42, { align: 'center' });
    doc.addImage(dataUrl, 'PNG', 55, 55, 100, 100);
    doc.setFontSize(12);
    doc.text('Scan with your phone camera to order fresh vegetables', 105, 170, {
      align: 'center',
    });
    doc.setFontSize(10);
    doc.text(`Contact: ${shop.contact_phone} | ${shop.address}`, 105, 182, {
      align: 'center',
    });
    doc.save(`${qr.code}-poster.pdf`);
  }

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold text-slate-900">QR Code Management</h2>

      <form
        onSubmit={createQr}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
      >
        <input
          type="text"
          required
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Label (e.g. Counter Stand)"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value as 'shop_qr' | 'home_qr' | 'campaign_qr')}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="shop_qr">Shop Counter QR</option>
          <option value="home_qr">Home Leaflet QR</option>
          <option value="campaign_qr">Campaign QR</option>
        </select>
        <input
          type="text"
          value={campaignName}
          onChange={(e) => setCampaignName(e.target.value)}
          placeholder="Campaign tag (optional)"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Generate QR
        </button>
        <label className="flex items-center gap-2 text-xs text-slate-600 sm:col-span-4">
          <input
            type="checkbox"
            checked={includeLogo}
            onChange={(e) => setIncludeLogo(e.target.checked)}
            className="accent-emerald-600"
          />
          Include shop badge in QR center
        </label>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {qrCodes.map((qr) => {
          const qrOrdersCount = orders.filter((o) => o.qr_code_id === qr.id).length;
          return (
            <div
              key={qr.id}
              className={`rounded-2xl border bg-white p-4 shadow-2xs ${
                qr.is_active ? 'border-slate-200' : 'border-red-200 bg-red-50/30 opacity-75'
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                    {qr.channel.replace('_', ' ')}
                  </span>
                  <h3 className="mt-1 text-sm font-bold text-slate-900">{qr.label}</h3>
                  <p className="text-xs text-slate-500">{qr.code}</p>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    qr.is_active ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {qr.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>

              {previews[qr.id] && (
                <div className="relative mx-auto my-3 flex h-44 w-44 items-center justify-center rounded-xl border border-slate-100 bg-white p-2">
                  <img src={previews[qr.id]} alt={qr.label} className="h-full w-full" />
                  {qr.include_logo && (
                    <div className="absolute flex h-9 w-9 items-center justify-center rounded-lg border-2 border-white bg-emerald-600 text-xs font-extrabold text-white shadow">
                      {shop.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
              )}

              <div className="mb-3 flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <span>
                  Scans: <strong>{qr.scan_count}</strong>
                </span>
                <span>
                  Orders: <strong>{qrOrdersCount}</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => downloadPng(qr)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> PNG
                </button>
                <button
                  type="button"
                  onClick={() => downloadPrintPdf(qr)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <FileText className="h-3.5 w-3.5" /> Print PDF
                </button>
                <button
                  type="button"
                  onClick={() => toggleActive(qr)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Power className="h-3.5 w-3.5" />
                  {qr.is_active ? 'Deactivate' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => regenerateQr(qr)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
