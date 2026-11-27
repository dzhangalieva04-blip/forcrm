import { cookies } from 'next/headers';
import { DEMO_COOKIE, handler, ok } from '@/lib/api';
import { authClient } from '@/lib/supabase';

export const POST = handler(async () => {
  try { const sb = await authClient(); await sb.auth.signOut(); } catch { /* уже вышли */ }
  (await cookies()).delete(DEMO_COOKIE);
  return ok({ ok: true });
});
