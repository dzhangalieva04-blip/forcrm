import type { SupabaseClient } from '@supabase/supabase-js';
import { body, dbErr, getCtx, getOwnerCtx, handler, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { aiJson } from '@/lib/ai';
import { getProfile, getSecret } from '@/lib/settings';
import { sendMail } from '@/lib/mailer';
import { planCampaign, pluralDays } from '@/lib/schedule';
import { CHANNELS, render } from '@/lib/templates';
import { todayIn } from '@/lib/time';
import { demoCompanies } from '@/lib/demo';

export const dynamic = 'force-dynamic';

type Filters = { hasWhatsapp?: boolean; hasEmail?: boolean; district?: string; stage?: string };

async function matchCompanies(db: SupabaseClient, cohortId: string, f: Filters) {
  let q = db.from('companies').select('*').eq('cohort_id', cohortId).eq('do_not_contact', false).limit(5000);
  if (f.stage) q = q.eq('stage', f.stage);
  if (f.district) q = q.ilike('district', `%${f.district}%`);
  if (f.hasEmail) q = q.not('email', 'is', null);
  const { data, error } = await q;
  dbErr(error);
  let list = data || [];
  if (f.hasWhatsapp) list = list.filter((c: any) => c.whatsapp || c.phone);
  const { data: stops } = await db.from('stop_list').select('value');
  const stopSet = new Set((stops || []).map((s: any) => s.value));
  return list.filter((c: any) => !(c.email && stopSet.has('e:' + c.email.toLowerCase())));
}

const TONES: Record<string, string> = { formal: 'официально и уважительно, на «Вы»', friendly: 'дружелюбно и тепло, но на «Вы»', short: 'очень коротко, 2–3 предложения, без воды' };

export const GET = handler(async () => {
  const c = await getCtx();
  if (c.demo) return ok({ campaigns: [{ id: 'k1', name: 'Стоматологии · ноябрь', status: 'active', channels: ['email', 'whatsapp', 'call'], created_at: new Date().toISOString(), sent: 34, total: 42 }] });
  const { data, error } = await c.db.from('campaigns').select('id,name,status,channels,created_at,cohort_id,queue_items(status)').order('created_at', { ascending: false });
  dbErr(error);
  return ok({ campaigns: (data || []).map((k: any) => ({ ...k, queue_items: undefined, total: k.queue_items.length, sent: k.queue_items.filter((i: any) => i.status === 'sent').length })) });
});

export const POST = handler(async (req: Request) => {
  const b = await body<any>(req);
  if (b.action === 'count') {
    const c = await getCtx();
    if (c.demo) return ok({ count: demoCompanies.length, sample: demoCompanies.slice(0, 3) });
    const list = await matchCompanies(c.db, b.cohort_id, b.filters || {});
    return ok({ count: list.length, sample: list.slice(0, 3) });
  }
  const { db } = await getOwnerCtx();
  const p = await getProfile(db);
  switch (b.action) {
    case 'generate': {
      const channels: string[] = b.channels || [];
      if (!b.offer?.trim()) throw new AppError(400, { what: 'Опишите оффер', why: 'Без него AI не поймёт, что предлагать.', fix: 'Напишите 1–3 предложения: что вы предлагаете и чем это полезно.' });
      const wantFu = b.followups?.d3 || b.followups?.d7;
      const schema = channels.map((ch) => `"${ch}": {${ch === 'email' ? '"subject": "...", ' : ''}"body": "..."${wantFu && ch !== 'call' ? ', "followup3": "...", "followup7": "..."' : ''}}`).join(', ');
      const prompt = `Ты помогаешь ${p.fullName} (${p.signature}) писать первые сообщения компаниям в Казахстане.
Оффер: ${b.offer}
Тон: ${TONES[b.tone] || TONES.friendly}.
Каналы: ${channels.map((c) => CHANNELS[c]?.label || c).join(', ')}.
Пример компании: ${b.sample?.name || 'Стоматология «Улыбка»'}, ${b.sample?.district || 'Бостандыкский район'}.
Требования:
- Используй переменные: {{название}} (компания), {{район}}, {{имя}} (контактное лицо, может быть пустым — пиши так, чтобы текст читался и без него), {{оффер}}, {{подпись}}.
- Email: тема до 60 символов, текст 60–120 слов, одна понятная просьба (короткий созвон или ответ).
- WhatsApp/Telegram/Instagram/TikTok: 2–4 коротких предложения, без ссылок в первом сообщении.
- LinkedIn: до 300 символов.
- call: короткий скрипт звонка (приветствие, 2 фразы про оффер, вопрос).
- followup3 — мягкое напоминание через 3 дня; followup7 — последнее касание через 7 дней.
- Не выдумывай цены, скидки и факты, которых нет в оффере. Без эмодзи-спама.
Верни ТОЛЬКО JSON вида: {${schema}}`;
      const templates = await aiJson<Record<string, any>>(db, prompt);
      return ok({ templates });
    }
    case 'test': {
      if (!p.ownEmail) throw new AppError(400, { what: 'Не указан ваш email для теста', why: 'Некуда отправить тест.', fix: 'Укажите свой email в «Профиле».', actionHref: '/profile', actionLabel: 'Профиль' });
      const gUser = await getSecret(db, 'gmail_user'), gPass = await getSecret(db, 'gmail_pass');
      if (!gUser || !gPass) throw new AppError(400, { what: 'Gmail не подключён', why: 'Письма уходят через ваш Gmail.', fix: 'Подключите Gmail в «Подключениях» (нужен пароль приложения).', actionHref: '/connections#gmail', actionLabel: 'Подключить' });
      const sample = b.sample || { name: 'Тестовая компания', district: 'Бостандыкский', city: 'Алматы' };
      const ctx = { offer: b.offer || '', signature: p.signature };
      const parts = Object.entries(b.templates || {}).map(([ch, t]: [string, any]) => `=== ${CHANNELS[ch]?.label || ch} ===\n${t.subject ? 'Тема: ' + render(t.subject, sample, ctx) + '\n' : ''}${render(t.body || '', sample, ctx)}`);
      const email = (b.templates || {}).email;
      try {
        await sendMail({ user: gUser, pass: gPass }, { to: p.ownEmail, subject: '[ТЕСТ ELYA] ' + (email?.subject ? render(email.subject, sample, ctx) : 'Проверка текстов кампании'), text: parts.join('\n\n'), fromName: p.fullName });
      } catch (e) { throw new AppError(502, { what: 'Gmail не отправил тест', why: (e as Error).message.slice(0, 200), fix: 'Проверьте пароль приложения Gmail в «Подключениях» (16 букв, без пробелов).', actionHref: '/connections#gmail', actionLabel: 'Подключения' }); }
      return ok({ ok: true, to: p.ownEmail });
    }
    case 'launch': {
      const channels: string[] = b.channels || [];
      if (!channels.length) throw new AppError(400, { what: 'Выберите хотя бы один канал', why: 'Кампании нужен канал.', fix: 'Вернитесь на шаг 3.' });
      const list = await matchCompanies(db, b.cohort_id, b.filters || {});
      const today = todayIn(p.timezone);
      const plan = planCampaign(list, channels, p.limits, today, b.followups || { d3: false, d7: false });
      const { data: camp, error } = await db.from('campaigns').insert({ name: b.name || 'Кампания ' + today, cohort_id: b.cohort_id, filters: b.filters || {}, offer: b.offer, tone: b.tone, channels, templates: b.templates, followups: b.followups || {}, status: 'active', launched_at: new Date().toISOString() }).select().single();
      dbErr(error);
      const byId = new Map(list.map((c: any) => [c.id, c]));
      const ctx = { offer: b.offer || '', signature: p.signature };
      const rows = plan.items.map((it) => {
        const t = (b.templates || {})[it.channel] || {};
        const tpl = it.step === 1 ? t.followup3 : it.step === 2 ? t.followup7 : t.body;
        const co: any = byId.get(it.company_id);
        return { campaign_id: camp!.id, company_id: it.company_id, channel: it.channel, step: it.step, scheduled_for: it.scheduled_for, subject: it.channel === 'email' ? render((it.step ? 'Re: ' : '') + (t.subject || ''), co, ctx) : null, body: render(tpl || '', co, ctx) };
      });
      for (let i = 0; i < rows.length; i += 500) { const { error: e2 } = await db.from('queue_items').insert(rows.slice(i, i + 500)); dbErr(e2); }
      return ok({ campaign: camp, summary: `${plan.total} компаний, ${plan.perDay} в день, займёт ${pluralDays(Math.max(1, plan.days))}`, skipped: plan.skipped.length });
    }
    case 'plan': {
      const list = await matchCompanies(db, b.cohort_id, b.filters || {});
      const plan = planCampaign(list, b.channels || [], p.limits, todayIn(p.timezone), b.followups || { d3: false, d7: false });
      return ok({ total: plan.total, perDay: plan.perDay, days: plan.days, counts: plan.counts, skipped: plan.skipped.length, text: `${plan.total} компаний, ${plan.perDay} в день, займёт ${pluralDays(Math.max(1, plan.days))}` });
    }
    case 'pause': case 'resume': {
      const { error } = await db.from('campaigns').update({ status: b.action === 'pause' ? 'paused' : 'active' }).eq('id', b.id);
      dbErr(error);
      return ok({ ok: true });
    }
    default: throw new AppError(400, { what: 'Неизвестное действие', why: String(b.action), fix: 'Обновите страницу.' });
  }
});
