import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(path.join(__dirname, '..', 'supabase', 'setup.sql'), 'utf8');
const fns = [...sql.matchAll(/create or replace function ([\w.]+)\([^)]*\)[\s\S]*?\$\$[\s\S]*?\$\$;/g)].map((m) => ({ name: m[1], body: m[0] }));
const outside = sql.replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, '');

describe('setup.sql', () => {
  it('все функции, которые читают auth.users, — security definer с пустым search_path', () => {
    const readers = fns.filter((f) => f.body.includes('auth.users'));
    expect(readers.map((f) => f.name)).toEqual(expect.arrayContaining(['public.elya_owner', 'public.elya_user_exists', 'public.elya_user_count', 'public.elya_health']));
    for (const f of readers) { expect(f.body).toMatch(/security definer/); expect(f.body).toMatch(/set search_path = ''/); }
  });
  it('elya_owner доступна обычной роли (иначе 403 при входе)', () => {
    expect(sql).toMatch(/grant execute on function public\.elya_owner\(\) to anon, authenticated, service_role/);
  });
  it('идемпотентный: только if not exists / or replace, без разрушающих операций вне функций', () => {
    expect(outside).not.toMatch(/\bdrop\s+(table|schema|function|policy)\b/i);
    expect(outside).not.toMatch(/\btruncate\b/i);
    expect(outside).not.toMatch(/\bdelete\s+from\b/i);
    for (const m of outside.matchAll(/create table (\S+)/gi)) expect(m[1]).toBe('if');
    expect(sql).toMatch(/if not exists \(select 1 from pg_policies/);
    expect(outside).toMatch(/on conflict \(id\) do nothing/);
  });
  it('Cron раз в минуту, адрес и секрет — в Vault', () => {
    expect(sql).toMatch(/cron\.schedule\('elya-worker', '\* \* \* \* \*'/);
    expect(sql).toMatch(/vault\.create_secret\(p_url, 'elya_worker_url'\)/);
    expect(sql).toMatch(/decrypted_secrets where name = 'elya_cron_secret'/);
  });
});
