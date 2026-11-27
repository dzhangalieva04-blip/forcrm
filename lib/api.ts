import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { AppError, demoBlocked } from './errors';
import { adminClient, getSessionUser } from './supabase';
import { safeLog, redact } from './crypto';

export const DEMO_COOKIE = 'elya_demo';

export type Ctx =
  | { demo: false; db: SupabaseClient; user: User }
  | { demo: true; db: null; user: null };

export async function getCtx(): Promise<Ctx> {
  const user = await getSessionUser();
  if (user) {
    const db = adminClient();
    const { data, error } = await db.rpc('elya_owner');
    if (error) throw new AppError(500, {
      code: 'db_missing', what: 'База не настроена',
      why: 'Не удалось проверить владельца: ' + error.message,
      fix: 'Выполните setup.sql в Supabase ещё раз.', actionLabel: 'Открыть мастер', actionHref: '/setup' });
    if (data !== user.id) throw new AppError(403, {
      code: 'not_owner', what: 'Это рабочее пространство другого пользователя',
      why: 'ELYA — приложение для одного человека.', fix: 'Войдите под аккаунтом владельца.', actionHref: '/login', actionLabel: 'Войти' });
    return { demo: false, db, user };
  }
  const store = await cookies();
  if (store.get(DEMO_COOKIE)?.value === '1') return { demo: true, db: null, user: null };
  throw new AppError(401, {
    code: 'auth', what: 'Вы не вошли', why: 'Сессия закончилась или вы ещё не входили.',
    fix: 'Войдите снова.', actionLabel: 'Войти', actionHref: '/login' });
}

export async function getOwnerCtx() {
  const c = await getCtx();
  if (c.demo) throw demoBlocked();
  return c;
}

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });

export function fail(e: unknown) {
  if (e instanceof AppError) return NextResponse.json({ error: e.human }, { status: e.status });
  safeLog('ELYA error:', e);
  const msg = e instanceof Error ? e.message : String(e);
  return NextResponse.json({ error: {
    code: 'unexpected', what: 'Что-то пошло не так',
    why: redact(msg).slice(0, 300),
    fix: 'Обновите страницу и попробуйте ещё раз. Если повторяется — откройте «Подключения» и нажмите «Проверить всё».',
    actionLabel: 'Подключения', actionHref: '/connections' } }, { status: 500 });
}

export function handler<T extends unknown[]>(fn: (...args: T) => Promise<Response>) {
  return async (...args: T) => {
    try { return await fn(...args); } catch (e) { return fail(e); }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { return {} as T; }
}

export function dbErr(error: { message: string } | null, what = 'Не удалось сохранить') {
  if (error) throw new AppError(500, { code: 'db', what, why: error.message, fix: 'Попробуйте ещё раз. Если повторяется — выполните setup.sql повторно.' });
}
