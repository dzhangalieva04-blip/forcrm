import { getCtx, handler, ok } from '@/lib/api';
import { demoToday } from '@/lib/demo';
import { getProfile } from '@/lib/settings';
import { geminiUsage } from '@/lib/ai';
import { todayIn } from '@/lib/time';

export const dynamic = 'force-dynamic';

export const GET = handler(async () => {
  const c = await getCtx();
  if (c.demo) return ok(demoToday);
  const db = c.db;
  const p = await getProfile(db);
  const today = todayIn(p.timezone);
  const [due, replied, calls, fu, companies, tasks, gem] = await Promise.all([
    db.from('queue_items').select('id', { count: 'exact', head: true }).eq('status', 'pending').lte('scheduled_for', today).eq('step', 0).neq('channel', 'call'),
    db.from('messages').select('id', { count: 'exact', head: true }).eq('direction', 'in').eq('handled', false),
    db.from('queue_items').select('id', { count: 'exact', head: true }).eq('status', 'pending').lte('scheduled_for', today).eq('channel', 'call'),
    db.from('queue_items').select('id', { count: 'exact', head: true }).eq('status', 'pending').lte('scheduled_for', today).gt('step', 0),
    db.from('companies').select('id', { count: 'exact', head: true }),
    db.from('tasks').select('id,title,due_at,company_id').eq('done', false).lte('due_at', today + 'T23:59:59+05:00').order('due_at').limit(10),
    geminiUsage(db).catch(() => null),
  ]);
  return ok({ toSend: due.count || 0, replied: replied.count || 0, callsToday: calls.count || 0, followups: fu.count || 0, hasCompanies: (companies.count || 0) > 0, tasks: tasks.data || [], gemini: gem });
});
