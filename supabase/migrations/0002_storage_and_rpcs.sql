-- ============================================================================
-- Storage Bucket & Helper RPCs
-- ============================================================================

-- Create public bucket for product & shop images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  TRUE,
  5242880, -- 5 MB max
  ARRAY['image/webp', 'image/avif', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

-- Public read access to product images
CREATE POLICY "Public read product images" ON storage.objects
  FOR SELECT USING (bucket_id = 'product-images');

-- Authenticated admin upload/update/delete
CREATE POLICY "Authenticated upload product images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images');

CREATE POLICY "Authenticated update product images" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images');

CREATE POLICY "Authenticated delete product images" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'product-images');

-- Safe atomic QR scan counter
CREATE OR REPLACE FUNCTION public.increment_qr_scan(p_code TEXT)
RETURNS TABLE (
  qr_code_id UUID,
  shop_id UUID,
  channel TEXT,
  campaign_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.qr_codes q
  SET scan_count = q.scan_count + 1,
      updated_at = NOW()
  WHERE q.code = p_code
    AND q.is_active = TRUE
  RETURNING q.id, q.shop_id, q.channel, q.campaign_name;
END;
$$;

-- Updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['shops', 'shop_settings', 'categories', 'products', 'qr_codes', 'customers', 'delivery_settings', 'orders']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated_at ON public.%s;', t, t);
    EXECUTE format('CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON public.%s FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', t, t);
  END LOOP;
END $$;
