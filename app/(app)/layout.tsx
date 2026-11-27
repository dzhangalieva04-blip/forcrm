import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Shell from '@/components/Shell';
import { DEMO_COOKIE } from '@/lib/api';
import { envReady } from '@/lib/env';
import { getSessionUser } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = envReady() ? await getSessionUser() : null;
  const demo = !user && (await cookies()).get(DEMO_COOKIE)?.value === '1';
  if (!user && !demo) redirect(envReady() ? '/login' : '/setup');
  return <Shell demo={demo}>{children}</Shell>;
}
