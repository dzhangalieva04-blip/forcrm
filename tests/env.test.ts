import { afterEach, describe, expect, it } from 'vitest';
import { checkEnv, encryptionKey, envReady, publishableKey, secretKey } from '@/lib/env';

const KEYS = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'ENCRYPTION_KEY', 'CRON_SECRET', 'ALLOW_SIGNUP'];
const set = (o: Record<string, string>) => { for (const k of KEYS) delete process.env[k]; Object.assign(process.env, o); };
const ENC = Buffer.alloc(32, 7).toString('base64');
afterEach(() => set({}));

describe('переменные окружения', () => {
  it('принимает новые ключи Supabase (publishable/secret)', () => {
    set({ NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x', SUPABASE_SECRET_KEY: 'sb_secret_y', ENCRYPTION_KEY: ENC, CRON_SECRET: 'x'.repeat(32) });
    expect(envReady()).toBe(true);
    expect(publishableKey()).toBe('sb_publishable_x');
    expect(secretKey()).toBe('sb_secret_y');
  });
  it('принимает старые ключи (anon/service_role)', () => {
    set({ NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'svc', ENCRYPTION_KEY: ENC, CRON_SECRET: 'x'.repeat(32) });
    expect(envReady()).toBe(true);
    const c = checkEnv();
    expect(c.find((x) => x.id === 'publishable')!.found).toBe('NEXT_PUBLIC_SUPABASE_ANON_KEY');
    expect(c.find((x) => x.id === 'secret')!.found).toBe('SUPABASE_SERVICE_ROLE_KEY');
  });
  it('объясняет, какой переменной нет и почему', () => {
    set({});
    const c = checkEnv();
    const pub = c.find((x) => x.id === 'publishable')!;
    expect(pub.ok).toBe(false);
    expect(pub.reason).toContain('NEXT_PUBLIC_SUPABASE_ANON_KEY');
  });
  it('ловит «ИМЯ=значение» в поле Value', () => {
    set({ CRON_SECRET: 'CRON_SECRET=abcdefabcdefabcdefabcdef' });
    expect(checkEnv().find((x) => x.id === 'cron')!.reason).toMatch(/только значение/);
  });
  it('ENCRYPTION_KEY должен быть 32 байта base64', () => {
    set({ ENCRYPTION_KEY: 'short' });
    expect(encryptionKey()).toBeNull();
    set({ ENCRYPTION_KEY: ENC });
    expect(encryptionKey()!.length).toBe(32);
  });
  it('ловит перепутанные ключи', () => {
    set({ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_zzz' });
    expect(checkEnv().find((x) => x.id === 'publishable')!.reason).toMatch(/СЕКРЕТНЫЙ/);
  });
});
