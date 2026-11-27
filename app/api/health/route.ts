import { ok } from '@/lib/api';
import { buildInfo, checkEnv, envReady } from '@/lib/env';
import { adminClient } from '@/lib/supabase';
import { classifyLogin } from '@/lib/loginErrors';

export const dynamic = 'force-dynamic';

export async function GET() {
  const env = checkEnv();
  const out: Record<string, unknown> = { env, build: buildInfo() };
  if (!envReady()) { out.db = { ok: false, reason: 'Сначала добавьте переменные окружения.' }; out.ok = false; return ok(out); }
  try {
    const db = adminClient();
    const { data, error } = await db.rpc('elya_health');
    if (error) {
      const c = classifyLogin({ envOk: true, dbError: { code: error.code, message: error.message } });
      out.db = { ok: false, reason: c.error?.what, fix: c.error?.fix, details: error.message };
      out.ok = false;
      return ok(out);
    }
    const last = data.last_worker_run ? new Date(data.last_worker_run).getTime() : 0;
    const cronFresh = !!last && Date.now() - last < 3 * 60_000;
    out.db = { ok: true, ...data, account: data.users > 0, cronFresh };
    out.ok = data.users > 0 && data.cron_job && cronFresh;
  } catch (e) {
    out.db = { ok: false, reason: (e as Error).message };
    out.ok = false;
  }
  return ok(out);
}
