import { body, getCtx, getOwnerCtx, handler, ok } from '@/lib/api';
import { DEFAULT_PROFILE, getProfile, mergeProfile, SAFE_LIMITS, setSetting } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export const GET = handler(async () => {
  const c = await getCtx();
  if (c.demo) return ok({ profile: DEFAULT_PROFILE, safe: SAFE_LIMITS });
  return ok({ profile: await getProfile(c.db), safe: SAFE_LIMITS });
});

export const PATCH = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const patch = await body<any>(req);
  const cur = await getProfile(db);
  const next = mergeProfile({ ...cur, ...patch, limits: { ...cur.limits, ...(patch.limits || {}) }, aiCalls: { ...cur.aiCalls, ...(patch.aiCalls || {}) }, callHours: { ...cur.callHours, ...(patch.callHours || {}) } });
  // Секретное поле «первая фраза» нельзя превратить в пустую: она собирается сервером всегда.
  next.geminiDailyLimit = Math.max(1, Math.min(1000, Number(next.geminiDailyLimit) || 20));
  next.aiCalls.budgetUsd = Math.max(0, Number(next.aiCalls.budgetUsd) || 0);
  await setSetting(db, 'profile', next);
  const warnings = Object.entries(next.limits).filter(([k, v]) => SAFE_LIMITS[k] && v > SAFE_LIMITS[k]).map(([k, v]) => `${k}: ${v} — выше безопасного (${SAFE_LIMITS[k]}). Риск блокировки аккаунта.`);
  return ok({ profile: next, warnings });
});
