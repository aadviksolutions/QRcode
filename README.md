# QR Vegetable Ordering & Management Platform

A lightweight, mobile-first QR-based vegetable ordering PWA built with **Next.js (TypeScript)**, **Tailwind CSS**, and **Supabase** (PostgreSQL, Auth, Storage, Realtime), with optional **Razorpay UPI** and **WhatsApp Business Cloud API** integrations.

---

## 1. Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role key (server-only, never exposed to browser) |
| `NEXT_PUBLIC_APP_URL` | Yes | Public app URL (e.g., `https://yourshop.vercel.app`) |
| `NEXT_PUBLIC_DEFAULT_SHOP_SLUG` | Yes | Default shop slug (e.g., `fresh-greens-market`) |
| `RAZORPAY_KEY_ID` | Optional | Razorpay Key ID for UPI payments |
| `RAZORPAY_KEY_SECRET` | Optional | Razorpay Key Secret for server-side signature verification |
| `RAZORPAY_WEBHOOK_SECRET` | Optional | Razorpay Webhook Secret |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Optional | Public Razorpay Key ID for Checkout UI |
| `WHATSAPP_API_VERSION` | Optional | Meta Graph API version (default `v20.0`) |
| `WHATSAPP_PHONE_NUMBER_ID` | Optional | WhatsApp Business Phone Number ID |
| `WHATSAPP_ACCESS_TOKEN` | Optional | WhatsApp Business Cloud API permanent token |
| `WHATSAPP_VERIFY_TOKEN` | Optional | Webhook verify token |

---

## 2. Database Setup & Migrations

1. Create a new project in [Supabase](https://supabase.com).
2. Open the **SQL Editor** and run the migrations in order:
   - `supabase/migrations/0001_initial_schema.sql` (20 normalized tables, indexes, RLS policies, Realtime publication)
   - `supabase/migrations/0002_storage_and_rpcs.sql` (`product-images` storage bucket, `increment_qr_scan` RPC, `updated_at` triggers)
3. *(Development / Demo only)* Run `supabase/seed.sql` to populate sample categories, vegetables, QR codes, and a sample offer.
4. **Create your Admin User**:
   - In Supabase **Authentication → Users**, create a user (email + password) for the shop owner.
   - Link that user to your shop in `public.admin_users`:
     ```sql
     INSERT INTO public.admin_users (shop_id, auth_user_id, email, full_name, role)
     VALUES (
       '11111111-1111-1111-1111-111111111111',
       '<AUTH_USER_UUID>',
       'owner@yourshop.com',
       'Shop Owner',
       'owner'
     );
     ```

---

## 3. Running Locally & Testing

```bash
npm install
npm test        # Runs Vitest unit tests (pricing, coupons, tokens, Razorpay HMAC, reports)
npm run build   # Verifies TypeScript & production Next.js build
npm run dev     # Starts local dev server at http://localhost:3000
```

---

## 4. Deployment (Vercel + Supabase)

1. Push this repository to GitHub.
2. Import the project in **Vercel**, add all environment variables from `.env.example`, and deploy.
3. Set `NEXT_PUBLIC_APP_URL` to your production Vercel URL so QR codes and WhatsApp tracking links point to your live domain.
4. *(Optional)* In Razorpay Dashboard, configure webhook URL: `https://your-domain/api/payments/razorpay/webhook`.

---

## 5. Shop Owner Admin Usage Guide

1. **Sign In**: Visit `/admin/login` with your shop owner email and password.
2. **Update Daily Vegetable Prices**: Open **Prices & Items → Daily Price Board**. Update prices, offer prices, or toggle stock availability across all vegetables and click **Save All Daily Prices**. Customers immediately see the updated prices and timestamp.
3. **Manage Incoming Orders**: Open **Orders**. New orders appear live without refreshing. Click **Accept → Start Preparing → Mark Ready / Out for Delivery → Mark Completed**, record cash payments as paid, print receipts, or contact customers on WhatsApp.
4. **Print QR Codes**: Open **QR Codes** to download PNGs or print-ready A4 PDF posters for your **Shop Counter QR** and **Home Leaflet QR**.
5. **View & Export Reports**: Open **Reports** to view daily/weekly/monthly sales, product-wise sales, and QR source performance, and export to **Excel** or **PDF**.
