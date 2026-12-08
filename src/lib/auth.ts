import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import type { AdminUser } from '@/types/database';

export async function getAuthenticatedAdmin(shopId?: string): Promise<AdminUser | null> {
  if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const adminClient = createSupabaseAdminClient();
  let query = adminClient
    .from('admin_users')
    .select('*')
    .eq('auth_user_id', user.id)
    .eq('is_active', true);

  if (shopId) {
    query = query.eq('shop_id', shopId);
  }

  const { data, error } = await query.limit(1).maybeSingle();
  if (error || !data) {
    return null;
  }

  return data as AdminUser;
}

export async function requireAdmin(shopId?: string): Promise<AdminUser> {
  const admin = await getAuthenticatedAdmin(shopId);
  if (!admin) {
    throw new Error('UNAUTHORIZED_ADMIN');
  }
  return admin;
}
