import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import type { AdminUser } from '@/types/database';

export async function withAdmin(
  handler: (adminUser: AdminUser) => Promise<NextResponse>
): Promise<NextResponse> {
  try {
    const adminUser = await requireAdmin();
    return await handler(adminUser);
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED_ADMIN') {
      return NextResponse.json({ error: 'Unauthorized admin access.' }, { status: 401 });
    }
    const msg = err instanceof Error ? err.message : 'Internal server error.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
