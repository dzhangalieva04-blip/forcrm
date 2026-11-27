import { body, dbErr, getCtx, getOwnerCtx, handler, ok } from '@/lib/api';
import { demoQueue } from '@/lib/demo';
import { AppError } from '@/lib/errors';
import { DEFAULT_LIMITS, getProfile } from '@/lib/settings';
import { todayIn } from '@/lib/time';

export const dynamic = 'force-dynamic';

export const GET = handler(async () => {
  const c = await getCtx();
  if (c.demo) return ok({ items: demoQueue, sentToday: {}, limits: DEFAULT_LIMITS });
  const db = c.db;
  const p = await getProfile(db);
  const today = todayIn(p.timezone);
  const { data, error } = await db.from('queue_items').select('*, company:companies(*), campaign:campaigns(name,status)').eq('status', 'pending').lte('scheduled_for', today).order('scheduled_for').order('step').limit(300);
  dbErr(error);
  const { data: sent } = await db.from('queue_items').select('channel').eq('status', 'sent').gte('sent_at', today + 'T00:00:00+05:00');
  const sentToday: Record<string, number> = {};
  for (const s of sent || []) sentToday[s.channel] = (sentToday[s.channel] || 0) + 1;
  const items = (data || []).filter((i: any) => i.campaign?.status !== 'paused' && !i.company?.do_not_contact);
  return ok({ items, sentToday, limits: p.limits });
});

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const { id, action, days } = await body<{ id: string; action: 'sent' | 'skip' | 'later'; days?: number }>(req);
  const { data: item } = await db.from('queue_items').select('*, company:companies(id,stage)').eq('id', id).maybeSingle();
  if (!item) throw new AppError(404, { what: 'Задача не найдена', why: 'Возможно, её уже отметили.', fix: 'Обновите страницу.' });
  if (action === 'sent') {
    const p = await getProfile(db);
    const today = todayIn(p.timezone);
    const { count } = await db.from('queue_items').select('id', { count: 'exact', head: true }).eq('channel', item.channel).eq('status', 'sent').gte('sent_at', today + 'T00:00:00+05:00');
    const limit = p.limits[item.channel] ?? 20;
    if ((count || 0) >= limit) throw new AppError(429, { what: `Дневной лимит для канала исчерпан: ${count} из ${limit}`, why: 'Лимиты защищают ваш аккаунт от блокировки платформой.', fix: 'Продолжите завтра. Лимит можно изменить в «Профиле», но поднимать выше безопасного не советуем.', actionHref: '/profile', actionLabel: 'Профиль' });
    await db.from('queue_items').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', id);
    await db.from('messages').insert({ company_id: item.company_id, channel: item.channel, direction: 'out', subject: item.subject, body: item.body, handled: true });
    if (item.company?.stage === 'new') await db.from('companies').update({ stage: 'contacted' }).eq('id', item.company_id);
  } else if (action === 'skip') {
    await db.from('queue_items').update({ status: 'skipped' }).eq('id', id);
  } else if (action === 'later') {
    const d = new Date(); d.setDate(d.getDate() + (days || 1));
    await db.from('queue_items').update({ scheduled_for: d.toISOString().slice(0, 10) }).eq('id', id);
  }
  return ok({ ok: true });
});
