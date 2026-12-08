'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ShoppingCart,
  IndianRupee,
  QrCode as QrIcon,
  Tag,
  Users,
  BarChart3,
  Settings,
  LogOut,
  ExternalLink,
  Leaf,
} from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { AdminOverviewTab } from '@/components/admin/AdminOverviewTab';
import { AdminOrdersTab } from '@/components/admin/AdminOrdersTab';
import { AdminProductsTab } from '@/components/admin/AdminProductsTab';
import { AdminQrTab } from '@/components/admin/AdminQrTab';
import { AdminCouponsTab } from '@/components/admin/AdminCouponsTab';
import { AdminCustomersTab } from '@/components/admin/AdminCustomersTab';
import { AdminReportsTab } from '@/components/admin/AdminReportsTab';
import { AdminSettingsTab } from '@/components/admin/AdminSettingsTab';
import type {
  AdminUser,
  Category,
  Coupon,
  Customer,
  DeliveryArea,
  DeliverySettings,
  NotificationLog,
  Order,
  OrderItem,
  Product,
  ProductPriceHistory,
  QrCode,
  Shop,
  ShopSettings,
} from '@/types/database';

type TabKey =
  | 'overview'
  | 'orders'
  | 'products'
  | 'qr'
  | 'coupons'
  | 'customers'
  | 'reports'
  | 'settings';

interface BootstrapData {
  adminUser: AdminUser;
  shop: Shop;
  settings: ShopSettings;
  deliverySettings: DeliverySettings;
  deliveryAreas: DeliveryArea[];
  categories: Category[];
  products: Product[];
  priceHistory: ProductPriceHistory[];
  qrCodes: QrCode[];
  coupons: Coupon[];
  orders: Array<Order & { order_items?: OrderItem[] }>;
  customers: Customer[];
  notificationLogs: NotificationLog[];
  integrations: { razorpayEnvConfigured: boolean; whatsappEnvConfigured: boolean };
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('overview');
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/bootstrap', { cache: 'no-store' });
      if (res.status === 401) {
        router.replace('/admin/login');
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to load dashboard.');
      } else {
        setData(json);
        setError(null);
      }
    } catch {
      setError('Network error while loading dashboard.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadBootstrap();
    }, 0);
    return () => clearTimeout(id);
  }, [loadBootstrap]);

  // Real-time incoming order updates via Supabase Realtime
  useEffect(() => {
    if (!data?.shop?.id || !isSupabaseConfigured()) return;
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`admin-orders-${data.shop.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `shop_id=eq.${data.shop.id}`,
        },
        () => {
          loadBootstrap();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [data?.shop?.id, loadBootstrap]);

  async function handleSignOut() {
    if (isSupabaseConfigured()) {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    }
    router.replace('/admin/login');
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        Loading shop admin dashboard...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <p className="text-sm font-semibold text-red-600">{error || 'Unable to load dashboard.'}</p>
          <button
            type="button"
            onClick={loadBootstrap}
            className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const newOrdersCount = data.orders.filter((o) => o.order_status === 'placed').length;

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    {
      key: 'orders',
      label: 'Orders',
      icon: <ShoppingCart className="h-4 w-4" />,
      badge: newOrdersCount > 0 ? newOrdersCount : undefined,
    },
    { key: 'products', label: 'Prices & Items', icon: <IndianRupee className="h-4 w-4" /> },
    { key: 'qr', label: 'QR Codes', icon: <QrIcon className="h-4 w-4" /> },
    { key: 'coupons', label: 'Offers', icon: <Tag className="h-4 w-4" /> },
    { key: 'customers', label: 'Customers', icon: <Users className="h-4 w-4" /> },
    { key: 'reports', label: 'Reports', icon: <BarChart3 className="h-4 w-4" /> },
    { key: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#f8faf8]">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">{data.shop.name}</h1>
              <p className="text-[11px] text-slate-500">
                Admin: {data.adminUser.full_name} ({data.adminUser.role})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/?shop=${encodeURIComponent(data.shop.slug)}`}
              target="_blank"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">View Store</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Scrollable Navigation Bar */}
        <nav className="border-t border-slate-100 bg-white">
          <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto no-scrollbar px-4 py-2">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  tab === item.key
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      tab === item.key ? 'bg-white text-emerald-700' : 'bg-red-600 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {tab === 'overview' && (
          <AdminOverviewTab
            orders={data.orders}
            onNavigateTab={(next) => setTab(next)}
          />
        )}
        {tab === 'orders' && (
          <AdminOrdersTab shop={data.shop} orders={data.orders} onRefresh={loadBootstrap} />
        )}
        {tab === 'products' && (
          <AdminProductsTab
            categories={data.categories}
            products={data.products}
            priceHistory={data.priceHistory}
            onRefresh={loadBootstrap}
          />
        )}
        {tab === 'qr' && (
          <AdminQrTab
            shop={data.shop}
            qrCodes={data.qrCodes}
            orders={data.orders}
            onRefresh={loadBootstrap}
          />
        )}
        {tab === 'coupons' && (
          <AdminCouponsTab
            coupons={data.coupons}
            products={data.products}
            categories={data.categories}
            onRefresh={loadBootstrap}
          />
        )}
        {tab === 'customers' && (
          <AdminCustomersTab customers={data.customers} orders={data.orders} />
        )}
        {tab === 'reports' && <AdminReportsTab shop={data.shop} />}
        {tab === 'settings' && (
          <AdminSettingsTab
            shop={data.shop}
            settings={data.settings}
            deliverySettings={data.deliverySettings}
            deliveryAreas={data.deliveryAreas}
            notificationLogs={data.notificationLogs}
            integrations={data.integrations}
            onRefresh={loadBootstrap}
          />
        )}
      </main>
    </div>
  );
}
