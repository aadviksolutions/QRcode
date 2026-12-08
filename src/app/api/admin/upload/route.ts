import { NextRequest, NextResponse } from 'next/server';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const ALLOWED_MIME_TYPES = new Set([
  'image/webp',
  'image/avif',
  'image/jpeg',
  'image/png',
]);

export async function POST(request: NextRequest) {
  return withAdmin(async (adminUser) => {
    const formData = await request.formData().catch(() => null);
    const file = formData?.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No image file provided.' }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: 'Only WebP, AVIF, JPEG, or PNG images are allowed.' },
        { status: 400 }
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'Image must be under 5 MB.' }, { status: 400 });
    }

    const ext = file.type.split('/')[1] || 'webp';
    const filePath = `${adminUser.shop_id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const admin = createSupabaseAdminClient();
    const { error } = await admin.storage
      .from('product-images')
      .upload(filePath, buffer, {
        contentType: file.type,
        cacheControl: '31536000',
        upsert: false,
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const { data: urlData } = admin.storage.from('product-images').getPublicUrl(filePath);
    return NextResponse.json({ url: urlData.publicUrl });
  });
}
