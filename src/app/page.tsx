import { Suspense } from 'react';
import Link from 'next/link';
import { Leaf } from 'lucide-react';
import { getStorefrontData } from '@/lib/storefront';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { StorefrontClient } from '@/components/customer/StorefrontClient';

async function StorefrontLoader({
  searchParams,
}: {
  searchParams: Promise<{ shop?: string; qr?: string }>;
}) {
  const params = await searchParams;
  const shopSlug = params.shop || undefined;
  const qrCode = params.qr || null;

  if (!isSupabaseAdminConfigured()) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8faf8] p-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Leaf className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            QR Vegetable Ordering Platform
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Supabase environment variables are not configured yet. Set{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              NEXT_PUBLIC_SUPABASE_URL
            </code>
            ,{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              NEXT_PUBLIC_SUPABASE_ANON_KEY
            </code>
            , and{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              SUPABASE_SERVICE_ROLE_KEY
            </code>{' '}
            in <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">.env.local</code>,
            then run the SQL migrations in <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">supabase/migrations/</code>.
          </p>
          <Link
            href="/admin/login"
            className="mt-5 inline-block rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Go to Admin Login
          </Link>
        </div>
      </div>
    );
  }

  if (qrCode) {
    const admin = createSupabaseAdminClient();
    try {
      await admin.rpc('increment_qr_scan', { p_code: qrCode });
    } catch {
      // Non-fatal QR scan tracking error
    }
  }

  const storefront = await getStorefrontData(shopSlug);
  if (!storefront) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8faf8] p-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">No Active Shop Found</h1>
          <p className="mt-2 text-sm text-slate-600">
            Run <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">supabase/seed.sql</code>{' '}
            or create a shop in your database to start taking orders.
          </p>
        </div>
      </div>
    );
  }

  return <StorefrontClient initialData={storefront} initialQrCode={qrCode} />;
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ shop?: string; qr?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f8faf8] text-sm text-slate-500">
          Loading fresh vegetables...
        </div>
      }
    >
      <StorefrontLoader searchParams={searchParams} />
    </Suspense>
  );
}
