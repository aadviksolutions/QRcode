'use client';

import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Download, FileSpreadsheet } from 'lucide-react';
import { formatISTDateTime, formatPaiseToINR } from '@/lib/format';
import type {
  CustomerSalesRow,
  ProductSalesRow,
  QrSourceRow,
  SalesSummary,
} from '@/lib/reports';
import type { Shop } from '@/types/database';

interface ReportPayload {
  period: string;
  summary: SalesSummary;
  productSales: ProductSalesRow[];
  customerSales: CustomerSalesRow[];
  qrSourceSales: QrSourceRow[];
  cancelledOrders: Array<{
    orderNumber: string;
    customerName: string;
    status: string;
    reason: string;
    totalPaise: number;
    placedAt: string;
  }>;
}

export function AdminReportsTab({ shop }: { shop: Shop }) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/reports?period=${period}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) setReport(json);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period]);

  function exportExcel() {
    if (!report) return;
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      { Metric: 'Total Orders', Value: report.summary.totalOrders },
      { Metric: 'Completed Orders', Value: report.summary.completedOrders },
      { Metric: 'Cancelled / Rejected', Value: report.summary.cancelledOrRejectedOrders },
      { Metric: 'Gross Sales (INR)', Value: report.summary.grossSalesPaise / 100 },
      { Metric: 'Discounts (INR)', Value: report.summary.totalDiscountPaise / 100 },
      { Metric: 'Delivery Fees (INR)', Value: report.summary.totalDeliveryFeePaise / 100 },
      { Metric: 'Paid Amount (INR)', Value: report.summary.paidAmountPaise / 100 },
      { Metric: 'Pending Payment (INR)', Value: report.summary.pendingPaymentPaise / 100 },
      { Metric: 'Pickup Orders', Value: report.summary.pickupCount },
      { Metric: 'Delivery Orders', Value: report.summary.deliveryCount },
      { Metric: 'Cash Sales (INR)', Value: report.summary.cashSalesPaise / 100 },
      { Metric: 'UPI Sales (INR)', Value: report.summary.upiSalesPaise / 100 },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

    const prodRows = report.productSales.map((p) => ({
      Vegetable: p.productName,
      Unit: p.unit,
      QtySold: p.quantitySold,
      RevenueINR: p.revenuePaise / 100,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodRows), 'Product Sales');

    const custRows = report.customerSales.map((c) => ({
      Customer: c.customerName,
      Phone: c.customerPhone,
      Orders: c.ordersCount,
      TotalSpentINR: c.totalSpentPaise / 100,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(custRows), 'Customer Sales');

    const qrRows = report.qrSourceSales.map((q) => ({
      Source: q.qrLabel,
      Channel: q.sourceChannel,
      Scans: q.scanCount,
      Orders: q.ordersCount,
      RevenueINR: q.revenuePaise / 100,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(qrRows), 'QR Sources');

    XLSX.writeFile(wb, `${shop.slug}-${period}-report.xlsx`);
  }

  function exportPdf() {
    if (!report) return;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`${shop.name} - ${period.toUpperCase()} Sales Report`, 14, 18);
    doc.setFontSize(10);
    doc.text(`Generated: ${formatISTDateTime(new Date())}`, 14, 25);

    autoTable(doc, {
      startY: 32,
      head: [['Metric', 'Value']],
      body: [
        ['Total Orders', String(report.summary.totalOrders)],
        ['Gross Sales', formatPaiseToINR(report.summary.grossSalesPaise)],
        ['Discounts', formatPaiseToINR(report.summary.totalDiscountPaise)],
        [
          'Pickup vs Delivery',
          `${report.summary.pickupCount} Pickup / ${report.summary.deliveryCount} Delivery`,
        ],
        [
          'Cash vs UPI',
          `${formatPaiseToINR(report.summary.cashSalesPaise)} Cash / ${formatPaiseToINR(report.summary.upiSalesPaise)} UPI`,
        ],
        ['Cancelled/Rejected', String(report.summary.cancelledOrRejectedOrders)],
      ],
    });

    if (report.productSales.length > 0) {
      autoTable(doc, {
        head: [['Vegetable', 'Unit', 'Qty Sold', 'Revenue']],
        body: report.productSales.map((p) => [
          p.productName,
          p.unit,
          String(p.quantitySold),
          formatPaiseToINR(p.revenuePaise),
        ]),
      });
    }

    doc.save(`${shop.slug}-${period}-report.pdf`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">Sales &amp; Analytics Reports</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setPeriod(p);
                }}
                className={`rounded-lg px-3 py-1.5 capitalize ${
                  period === p ? 'bg-emerald-600 text-white' : 'text-slate-600'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!report}
            onClick={exportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Excel
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={exportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-emerald-600" /> PDF
          </button>
        </div>
      </div>

      {loading || !report ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Loading report...
        </div>
      ) : (
        <div className="space-y-4">
          {/* Summary Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Gross Sales</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {formatPaiseToINR(report.summary.grossSalesPaise)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Pickup / Delivery</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {report.summary.pickupCount} / {report.summary.deliveryCount}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Cash / UPI</p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatPaiseToINR(report.summary.cashSalesPaise)} /{' '}
                {formatPaiseToINR(report.summary.upiSalesPaise)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Discounts Given</p>
              <p className="mt-1 text-xl font-extrabold text-emerald-700">
                {formatPaiseToINR(report.summary.totalDiscountPaise)}
              </p>
            </div>
          </div>

          {/* Product-wise & QR-source */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-bold text-slate-900">Product-wise Sales</h3>
              {report.productSales.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No product sales in this period.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 text-xs">
                  {report.productSales.map((p) => (
                    <li key={`${p.productName}-${p.unit}`} className="flex justify-between py-2">
                      <span className="font-medium text-slate-800">
                        {p.productName} ({p.unit})
                      </span>
                      <span className="text-slate-600">
                        {p.quantitySold} sold • <strong>{formatPaiseToINR(p.revenuePaise)}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-bold text-slate-900">QR Source Performance</h3>
              {report.qrSourceSales.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No QR-attributed orders yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 text-xs">
                  {report.qrSourceSales.map((q, i) => (
                    <li key={i} className="flex justify-between py-2">
                      <span className="font-medium text-slate-800">{q.qrLabel}</span>
                      <span className="text-slate-600">
                        {q.ordersCount} orders • <strong>{formatPaiseToINR(q.revenuePaise)}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
