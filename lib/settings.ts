import type { SupabaseClient } from '@supabase/supabase-js';
import { decrypt, encrypt, last4 } from './crypto';
import { encryptionKey } from './env';
import { AppError } from './errors';
import { monthIn, todayIn } from './time';

export const CHANNEL_IDS = ['email', 'whatsapp', 'telegram', 'instagram', 'linkedin', 'tiktok', 'call'] as const;
export type ChannelId = (typeof CHANNEL_IDS)[number];

export const DEFAULT_LIMITS: Record<string, number> = { email: 50, whatsapp: 20, telegram: 20, instagram: 15, linkedin: 15, tiktok: 10, call: 15, ai_call: 5 };
export const SAFE_LIMITS: Record<string, number> = { email: 100, whatsapp: 30, telegram: 30, instagram: 20, linkedin: 20, tiktok: 15, call: 40, ai_call: 15 };

export type Profile = {
  name: string; fullName: string; signature: string; ownEmail: string;
  timezone: string; theme: 'dark' | 'light';
  limits: Record<string, number>;
  geminiDailyLimit: number; geminiModel: string;
  placesEnabled: boolean; placesMonthlyFree: number;
  callHours: { from: number; to: number; weekdays: number[] };
  aiCalls: {
    enabled: boolean; budgetUsd: number; ratePerMinUsd: number; avgMinutes: number;
    recordCalls: boolean; introSuffix: string; consentAt: string | null; voiceId: string | null;
    agentId: string | null; phoneNumberId: string; provider: 'twilio' | 'sip';
  };
};

export const DEFAULT_PROFILE: Profile = {
  name: 'Эльвира', fullName: 'Эльвира Джангалиева', signature: 'Эльвира, Алматы', ownEmail: '',
  timezone: 'Asia/Almaty', theme: 'dark', limits: DEFAULT_LIMITS,
  geminiDailyLimit: 20, geminiModel: '', placesEnabled: false, placesMonthlyFree: 5000,
  callHours: { from: 10, to: 18, weekdays: [1, 2, 3, 4, 5] },
  aiCalls: { enabled: false, budgetUsd: 3, ratePerMinUsd: 0.15, avgMinutes: 2, recordCalls: false,
    introSuffix: 'Удобно минуту поговорить?', consentAt: null, voiceId: null, agentId: null, phoneNumberId: '', provider: 'twilio' },
};

export function mergeProfile(v: Partial<Profile> | null | undefined): Profile {
  const p = v || {};
  return {
    ...DEFAULT_PROFILE, ...p,
    limits: { ...DEFAULT_LIMITS, ...(p.limits || {}) },
    callHours: { ...DEFAULT_PROFILE.callHours, ...(p.callHours || {}) },
    aiCalls: { ...DEFAULT_PROFILE.aiCalls, ...(p.aiCalls || {}) },
  };
}

export async function getSetting<T>(db: SupabaseClient, key: string, fallback: T): Promise<T> {
  const { data } = await db.from('app_settings').select('value').eq('key', key).maybeSingle();
  return (data?.value ?? fallback) as T;
}
export async function setSetting(db: SupabaseClient, key: string, value: unknown) {
  const { error } = await db.from('app_settings').upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw new AppError(500, { what: 'Не удалось сохранить настройку', why: error.message, fix: 'Попробуйте ещё раз.' });
}
export const getProfile = async (db: SupabaseClient) => mergeProfile(await getSetting<Partial<Profile> | null>(db, 'profile', null));

function needKey(): Buffer {
  const k = encryptionKey();
  if (!k) throw new AppError(503, { code: 'no_encryption_key', what: 'Нельзя сохранить ключ',
    why: 'Не задан ENCRYPTION_KEY — без него ключи нечем зашифровать.', fix: 'Добавьте ENCRYPTION_KEY в Vercel (мастер сгенерирует его).', actionLabel: 'Открыть мастер', actionHref: '/setup' });
  return k;
}

export async function setSecret(db: SupabaseClient, name: string, value: string) {
  const { error } = await db.from('secrets').upsert({ name, ciphertext: encrypt(value, needKey()), last4: last4(value), updated_at: new Date().toISOString() });
  if (error) throw new AppError(500, { what: 'Не удалось сохранить ключ', why: error.message, fix: 'Попробуйте ещё раз.' });
}
export async function getSecret(db: SupabaseClient, name: string): Promise<string | null> {
  const { data } = await db.from('secrets').select('ciphertext').eq('name', name).maybeSingle();
  if (!data) return null;
  try { return decrypt(data.ciphertext, needKey()); }
  catch { throw new AppError(500, { code: 'decrypt', what: 'Не удалось расшифровать сохранённый ключ', why: 'Скорее всего, ENCRYPTION_KEY в Vercel поменялся после сохранения ключей.', fix: 'Сохраните этот ключ заново в «Подключениях».', actionHref: '/connections', actionLabel: 'Подключения' }); }
}
export async function deleteSecret(db: SupabaseClient, name: string) {
  await db.from('secrets').delete().eq('name', name);
}
export async function secretsMeta(db: SupabaseClient) {
  const { data } = await db.from('secrets').select('name,last4,updated_at');
  const m: Record<string, { last4: string | null; updated_at: string }> = {};
  for (const r of data || []) m[r.name] = { last4: r.last4, updated_at: r.updated_at };
  return m;
}

export async function usageGet(db: SupabaseClient, period: string, kind: string): Promise<number> {
  const { data } = await db.from('usage_counters').select('count').eq('period', period).eq('kind', kind).maybeSingle();
  return Number(data?.count || 0);
}
export async function usageAdd(db: SupabaseClient, period: string, kind: string, delta = 1): Promise<number> {
  const { data, error } = await db.rpc('elya_usage_add', { p_period: period, p_kind: kind, p_delta: delta });
  if (error) throw new AppError(500, { what: 'Не удалось обновить счётчик', why: error.message, fix: 'Выполните setup.sql повторно.' });
  return Number(data || 0);
}
export const dayPeriod = (tz: string) => todayIn(tz);
export const monthPeriod = (tz: string) => monthIn(tz);
