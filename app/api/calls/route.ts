import { body, dbErr, getCtx, getOwnerCtx, handler, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { aiJson } from '@/lib/ai';
import { getProfile, getSecret, setSetting } from '@/lib/settings';
import { buildAgentPrompt, buildFirstMessage, canAiCall, estimateCost, mandatoryIntro, toGenitive } from '@/lib/calls';
import { createAgent, outboundCall } from '@/lib/elevenlabs';
import { isStopped } from '@/lib/stop';
import { todayIn } from '@/lib/time';
import { demoQueue } from '@/lib/demo';

export const dynamic = 'force-dynamic';

async function aiStatus(db: any) {
  const p = await getProfile(db);
  const month = todayIn(p.timezone).slice(0, 7);
  const today = todayIn(p.timezone);
  const { data: monthCalls } = await db.from('calls').select('cost_usd,created_at').eq('mode', 'ai').gte('created_at', month + '-01T00:00:00+05:00');
  const spent = (monthCalls || []).reduce((s: number, c: any) => s + Number(c.cost_usd || 0), 0);
  const todayCount = (monthCalls || []).filter((c: any) => todayIn(p.timezone, new Date(c.created_at)) === today).length;
  const keysReady = !!(await getSecret(db, 'elevenlabs')) && !!p.aiCalls.phoneNumberId && !!p.aiCalls.voiceId;
  const eleven = !!(await getSecret(db, 'elevenlabs'));
  return { p, spent: Math.round(spent * 100) / 100, todayCount, keysReady, eleven, intro: mandatoryIntro(toGenitive(p.fullName)) };
}

export const GET = handler(async () => {
  const c = await getCtx();
  if (c.demo) return ok({ items: demoQueue.filter((q) => q.channel === 'call'), history: [], ai: { enabled: false, keysReady: false, eleven: false, spent: 0, budget: 3, todayCount: 0, dailyLimit: 5, intro: mandatoryIntro('Эльвиры Джангалиевой') } });
  const db = c.db;
  const s = await aiStatus(db);
  const today = todayIn(s.p.timezone);
  const [{ data: items }, { data: history }] = await Promise.all([
    db.from('queue_items').select('*, company:companies(*), campaign:campaigns(name,offer)').eq('channel', 'call').eq('status', 'pending').lte('scheduled_for', today).order('scheduled_for').limit(100),
    db.from('calls').select('*, company:companies(id,name)').order('created_at', { ascending: false }).limit(50),
  ]);
  return ok({ items: items || [], history: history || [], ai: { enabled: s.p.aiCalls.enabled, keysReady: s.keysReady, eleven: s.eleven, consent: !!s.p.aiCalls.consentAt, spent: s.spent, budget: s.p.aiCalls.budgetUsd, todayCount: s.todayCount, dailyLimit: s.p.limits.ai_call, rate: s.p.aiCalls.ratePerMinUsd, avgMinutes: s.p.aiCalls.avgMinutes, record: s.p.aiCalls.recordCalls, introSuffix: s.p.aiCalls.introSuffix, intro: s.intro, hours: s.p.callHours } });
});

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const b = await body<any>(req);
  switch (b.action) {
    case 'script': {
      const { data: c } = await db.from('companies').select('*').eq('id', b.company_id).single();
      const p = await getProfile(db);
      const r = await aiJson<any>(db, `Подготовь скрипт телефонного звонка от ${p.fullName} в компанию «${c.name}» (${c.category || 'бизнес'}, ${c.city || 'Алматы'}${c.district ? ', ' + c.district : ''}).
Оффер: ${b.offer || 'коротко представиться и предложить сотрудничество'}.
Верни ТОЛЬКО JSON: {"greeting": "...", "pitch": ["...", "..."], "objections": [{"q": "Не интересно", "a": "..."}, {"q": "Пришлите на почту", "a": "..."}, {"q": "Кто вы?", "a": "..."}], "close": "..."}
Коротко, по-человечески, на «Вы». Цель — договориться о встрече или отправке информации. Не выдумывай цены и факты.`);
      return ok({ script: r });
    }
    case 'result': {
      const outcomes = ['reached', 'no_answer', 'callback', 'interest', 'refuse'];
      if (!outcomes.includes(b.outcome)) throw new AppError(400, { what: 'Выберите итог звонка', why: 'Итог не выбран.', fix: 'Нажмите один из вариантов.' });
      const { error } = await db.from('calls').insert({ company_id: b.company_id, mode: b.mode || 'self', outcome: b.outcome, note: b.note || null, callback_at: b.callback_at || null });
      dbErr(error);
      const stage = b.outcome === 'interest' ? 'call' : b.outcome === 'refuse' ? 'lost' : b.outcome === 'reached' ? 'replied' : null;
      if (stage) await db.from('companies').update({ stage }).eq('id', b.company_id);
      if (b.outcome === 'callback') {
        const { data: c } = await db.from('companies').select('name').eq('id', b.company_id).single();
        await db.from('tasks').insert({ company_id: b.company_id, title: `Перезвонить: ${c?.name || ''}`, due_at: b.callback_at || new Date(Date.now() + 86400_000).toISOString() });
      }
      if (b.queue_id) await db.from('queue_items').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', b.queue_id);
      if (b.note) await db.from('companies').update({ comment: b.note }).eq('id', b.company_id).is('comment', null);
      return ok({ ok: true });
    }
    case 'estimate': {
      const p = await getProfile(db);
      const n = Math.max(1, Number(b.count) || 1);
      return ok({ cost: estimateCost(n, p.aiCalls.avgMinutes, p.aiCalls.ratePerMinUsd), text: `${n} звонков × ~${p.aiCalls.avgMinutes} мин × $${p.aiCalls.ratePerMinUsd}/мин ≈ $${estimateCost(n, p.aiCalls.avgMinutes, p.aiCalls.ratePerMinUsd)}` });
    }
    case 'ai': {
      const s = await aiStatus(db);
      const { data: c } = await db.from('companies').select('*').eq('id', b.company_id).single();
      const next = estimateCost(1, s.p.aiCalls.avgMinutes, s.p.aiCalls.ratePerMinUsd);
      const chk = canAiCall({ now: new Date(), tz: s.p.timezone, hours: s.p.callHours, enabled: s.p.aiCalls.enabled, keysReady: s.keysReady, consent: !!s.p.aiCalls.consentAt, phone: c?.phone, doNotContact: !!c?.do_not_contact, stopListed: c ? await isStopped(db, c) : false, lastAiCallAt: c?.last_ai_call_at, todayCount: s.todayCount, dailyLimit: s.p.limits.ai_call, spentUsd: s.spent, budgetUsd: s.p.aiCalls.budgetUsd, nextCostUsd: next, confirmedOrgNumber: !!b.confirmedOrgNumber });
      if (!chk.ok) throw new AppError(400, { what: 'AI-звонок не запущен', why: chk.reason, fix: 'Исправьте причину или позвоните сами (режим «Позвоню сама» — бесплатно).' });
      const key = (await getSecret(db, 'elevenlabs'))!;
      const owner = toGenitive(s.p.fullName);
      const firstMessage = buildFirstMessage(owner, s.p.aiCalls.introSuffix, s.p.aiCalls.recordCalls);
      let campaign: any = null;
      if (b.queue_id) ({ data: campaign } = await db.from('queue_items').select('campaign:campaigns(offer), body').eq('id', b.queue_id).single());
      const prompt = buildAgentPrompt({ ownerName: owner, offer: campaign?.campaign?.offer || b.offer || '', script: campaign?.body || b.script || '', companyName: c.name, record: s.p.aiCalls.recordCalls });
      let agentId = s.p.aiCalls.agentId;
      try {
        if (!agentId) { agentId = await createAgent(key, s.p.aiCalls.voiceId!, firstMessage, prompt); await setSetting(db, 'profile', { ...s.p, aiCalls: { ...s.p.aiCalls, agentId } }); }
        const r = await outboundCall(key, { provider: s.p.aiCalls.provider, agentId, phoneNumberId: s.p.aiCalls.phoneNumberId, to: c.phone, firstMessage, prompt });
        await db.from('calls').insert({ company_id: c.id, mode: 'ai', status: 'in_progress', provider_call_id: r.conversation_id || null, cost_usd: next });
        await db.from('companies').update({ last_ai_call_at: new Date().toISOString() }).eq('id', c.id);
        if (b.queue_id) await db.from('queue_items').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', b.queue_id);
        return ok({ ok: true, firstMessage });
      } catch (e) {
        throw new AppError(502, { what: 'Провайдер не начал звонок', why: (e as Error).message.slice(0, 250), fix: 'Проверьте в ElevenLabs, что номер импортирован (Phone Numbers) и на балансе есть деньги/минуты.' });
      }
    }
    default: throw new AppError(400, { what: 'Неизвестное действие', why: String(b.action), fix: 'Обновите страницу.' });
  }
});
