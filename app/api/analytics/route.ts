import { getCtx, handler, ok } from '@/lib/api';
import { demoAnalytics } from '@/lib/demo';
import { CHANNELS } from '@/lib/templates';

export const dynamic = 'force-dynamic';

type Row = { key: string; sent: number; replied: number };

export const GET = handler(async () => {
  const c = await getCtx();
  if (c.demo) return ok(demoAnalytics);
  const db = c.db;
  const [{ data: sent }, { data: inbound }, { data: calls }] = await Promise.all([
    db.from('queue_items').select('company_id,channel,step,sent_at,campaign:campaigns(id,name),company:companies(cohort:cohorts(name))').eq('status', 'sent').limit(20000),
    db.from('messages').select('company_id,created_at').eq('direction', 'in').limit(20000),
    db.from('calls').select('company_id,outcome,mode').limit(20000),
  ]);
  const firstReply = new Map<string, number>();
  for (const m of inbound || []) { const t = new Date(m.created_at).getTime(); if (!firstReply.has(m.company_id) || firstReply.get(m.company_id)! > t) firstReply.set(m.company_id, t); }
  const agg = (keyOf: (s: any) => string) => {
    const m = new Map<string, Row & { set: Set<string> }>();
    for (const s of sent || []) {
      const k = keyOf(s);
      const r = m.get(k) || { key: k, sent: 0, replied: 0, set: new Set<string>() };
      r.sent++;
      const fr = firstReply.get(s.company_id);
      if (fr && fr > new Date(s.sent_at).getTime() && !r.set.has(s.company_id)) { r.replied++; r.set.add(s.company_id); }
      m.set(k, r);
    }
    return [...m.values()].map(({ set, ...r }) => r).sort((a, b) => b.sent - a.sent);
  };
  const byChannel = agg((s) => CHANNELS[s.channel]?.label || s.channel);
  const byCohort = agg((s) => s.company?.cohort?.name || 'Без когорты');
  const byTemplate = agg((s) => `${s.campaign?.name || 'Кампания'} · ${CHANNELS[s.channel]?.label || s.channel} · ${['первое', 'follow-up 3 дня', 'follow-up 7 дней'][s.step] || 'шаг ' + s.step}`);
  const best = byTemplate.filter((r) => r.sent >= 5).sort((a, b) => b.replied / b.sent - a.replied / a.sent)[0] || null;
  const callStats = { total: (calls || []).length, interest: (calls || []).filter((x: any) => ['interest', 'meeting'].includes(x.outcome)).length };
  return ok({ byChannel, byCohort, byTemplate, best, callStats });
});
