import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { publishableKey, secretKey, supabaseUrl } from './env';
import { AppError } from './errors';

const notConfigured = () =>
  new AppError(503, {
    code: 'not_configured',
    what: 'Приложение ещё не подключено к базе',
    why: 'Не найдены адрес или ключи Supabase в настройках Vercel.',
    fix: 'Откройте мастер настройки и пройдите шаг «Supabase».',
    actionLabel: 'Открыть мастер', actionHref: '/setup',
  });

export function adminClient(): SupabaseClient {
  const url = supabaseUrl(), key = secretKey();
  if (!url || !key) throw notConfigured();
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function authClient() {
  const url = supabaseUrl(), key = publishableKey();
  if (!url || !key) throw notConfigured();
  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* в серверных компонентах нельзя писать cookie — это нормально */ }
      },
    },
  });
}

export async function getSessionUser() {
  try {
    const sb = await authClient();
    const { data } = await sb.auth.getUser();
    return data.user ?? null;
  } catch {
    return null;
  }
}
