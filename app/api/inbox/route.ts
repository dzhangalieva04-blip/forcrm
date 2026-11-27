import { body, dbErr, getCtx, getOwnerCtx, handler, ok } from '@/lib/api';
import { demoInbox } from '@/lib/demo';
import { AppError } from '@/lib/errors';
import { aiJson } from '@/lib/ai';
import { getProfile } from '@/lib/settings';
import { AI_VERDICTS, isStage, type Verdict } from '@/lib/stages';
import { stopCompany } from '@/lib/stop';

export const dynamic = 'force-dynamic';

export const GET = handler(async () => {
  const c = await getCtx();
  if (c.demo) return ok({ messages: demoInbox });
  const { data, error } = await c.db.from('messages').select('*, company:companies(id,name,stage,email,phone,whatsapp,telegram)').eq('direction', 'in').order('handled').order('created_at', { ascending: false }).limit(200);
  dbErr(error);
  return ok({ messages: data || [] });
});

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const b = await body<any>(req);
  switch (b.action) {
    case 'add': {
      if (!b.text?.trim()) throw new AppError(400, { what: 'Вставьте текст ответа', why: 'Поле пустое.', fix: 'Скопируйте ответ из WhatsApp/Instagram и вставьте сюда.' });
      const { data, error } = await db.from('messages').insert({ company_id: b.company_id || null, channel: b.channel || 'whatsapp', direction: 'in', body: b.text.trim(), from_label: b.from_label || null }).select().single();
      dbErr(error);
      if (b.company_id) await db.from('companies').update({ stage: 'replied' }).eq('id', b.company_id).in('stage', ['new', 'contacted']);
      return ok({ message: data });
    }
    case 'classify': {
      const { data: m } = await db.from('messages').select('*, company:companies(name)').eq('id', b.id).single();
      const p = await getProfile(db);
      const r = await aiJson<{ verdict: Verdict; draft: string }>(db, `Компания «${m.company?.name || 'неизвестно'}» ответила на наше предложение (${p.fullName}).
Ответ: """${String(m.body).slice(0, 3000)}"""
Определи verdict: interest (интересно, хотят подробностей), meeting (согласны на созвон/встречу), later (просят написать позже), refuse (отказ).
Напиши draft — короткий вежливый ответ от имени ${p.name} на «Вы», без выдуманных цен и условий.
Верни ТОЛЬКО JSON: {"verdict": "...", "draft": "..."}`);
      const verdict = (r.verdict in AI_VERDICTS ? r.verdict : 'interest') as Verdict;
      await db.from('messages').update({ ai_stage: verdict, ai_draft: r.draft }).eq('id', b.id);
      return ok({ verdict, label: AI_VERDICTS[verdict].label, stage: AI_VERDICTS[verdict].stage, draft: r.draft });
    }
    case 'apply': {
      if (!isStage(b.stage)) throw new AppError(400, { what: 'Неизвестный этап', why: String(b.stage), fix: 'Обновите страницу.' });
      const { data: m } = await db.from('messages').select('company_id').eq('id', b.id).single();
      if (m?.company_id) await db.from('companies').update({ stage: b.stage }).eq('id', m.company_id);
      if (b.later && m?.company_id) await db.from('tasks').insert({ company_id: m.company_id, title: 'Написать снова (просили позже)', due_at: new Date(Date.now() + 14 * 86400_000).toISOString() });
      await db.from('messages').update({ handled: true }).eq('id', b.id);
      return ok({ ok: true });
    }
    case 'link': {
      await db.from('messages').update({ company_id: b.company_id }).eq('id', b.id);
      return ok({ ok: true });
    }
    case 'handled': await db.from('messages').update({ handled: true }).eq('id', b.id); return ok({ ok: true });
    case 'stop': {
      const { data: m } = await db.from('messages').select('company_id').eq('id', b.id).single();
      if (m?.company_id) await stopCompany(db, m.company_id);
      await db.from('messages').update({ handled: true }).eq('id', b.id);
      return ok({ ok: true });
    }
    default: throw new AppError(400, { what: 'Неизвестное действие', why: String(b.action), fix: 'Обновите страницу.' });
  }
});
