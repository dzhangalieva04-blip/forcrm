import type { SupabaseClient } from '@supabase/supabase-js';
import { getProfile, getSecret, getSetting, setSetting, usageGet } from './settings';
import { fetchInbox, sendMail, stripQuoted } from './mailer';
import { getUpdates, parseUpdate, sendMessage } from './telegram';
import { editedSince, upsertPage } from './notion';
import { getConversation, transcriptText } from './elevenlabs';
import { nextEmailDelayMs } from './schedule';
import { todayIn } from './time';
import { hmacToken, redact } from './crypto';
import { encryptionKey } from './env';
import { pushAll } from './push';
import { isStopped, stopCompany } from './stop';
import { wantsHuman, wantsStop } from './calls';
import { ai } from './ai';

type Log = Record<string, unknown>;
const every = async (db: SupabaseClient, key: string, minutes: number) => {
  const last = await getSetting<string | null>(db, key, null);
  if (last && Date.now() - new Date(last).getTime() < minutes * 60_000 - 5_000) return false;
  await setSetting(db, key, new Date().toISOString());
  return true;
};

export function unsubscribeToken(companyId: string): string | null {
  const k = encryptionKey();
  return k ? `${companyId}.${hmacToken(companyId, k)}` : null;
}

async function notifyInbound(db: SupabaseClient, title: string, body: string) {
  try { await pushAll(db, { title, body: body.slice(0, 120), url: '/inbox' }); } catch { /* push необязателен */ }
  try {
    const tg = await getSecret(db, 'telegram');
    const chat = await getSetting<number | null>(db, 'telegram_owner_chat', null);
    if (tg && chat) await sendMessage(tg, chat, `ELYA: ${title}\n${body.slice(0, 300)}`);
  } catch { /* необязательно */ }
}

// Письма: одно за запуск, только из подтверждённых кампаний, пауза 60–180 с, дневной лимит.
async function sendEmails(db: SupabaseClient, log: Log) {
  const p = await getProfile(db);
  const gUser = await getSecret(db, 'gmail_user'), gPass = await getSecret(db, 'gmail_pass');
  if (!gUser || !gPass) { log.email = 'Gmail не подключён'; return; }
  const nextAt = await getSetting<string | null>(db, 'next_email_at', null);
  if (nextAt && new Date(nextAt).getTime() > Date.now()) { log.email = 'пауза между письмами'; return; }
  const today = todayIn(p.timezone);
  const { count } = await db.from('queue_items').select('id', { count: 'exact', head: true }).eq('channel', 'email').eq('status', 'sent').gte('sent_at', today + 'T00:00:00+05:00');
  if ((count || 0) >= (p.limits.email || 50)) { log.email = 'дневной лимит'; return; }
  const { data: items } = await db.from('queue_items').select('*, company:companies(*), campaign:campaigns(status)').eq('channel', 'email').eq('status', 'pending').lte('scheduled_for', today).order('scheduled_for').order('step').limit(5);
  const item = (items || []).find((i: any) => i.campaign?.status === 'active');
  if (!item) { log.email = 'нечего отправлять'; return; }
  const c = item.company;
  if (!c?.email || (await isStopped(db, c))) {
    await db.from('queue_items').update({ status: 'skipped', error: c?.email ? 'стоп-лист' : 'нет email' }).eq('id', item.id);
    log.email = 'пропущено'; return;
  }
  const origin = await getSetting<string | null>(db, 'app_url', null);
  const tok = unsubscribeToken(c.id);
  try {
    const mid = await sendMail({ user: gUser, pass: gPass }, { to: c.email, subject: item.subject || 'Предложение', text: item.body, fromName: p.fullName, unsubscribeUrl: origin && tok ? `${origin}/u/${tok}` : undefined });
    await db.from('queue_items').update({ status: 'sent', sent_at: new Date().toISOString(), error: null }).eq('id', item.id);
    await db.from('messages').insert({ company_id: c.id, channel: 'email', direction: 'out', subject: item.subject, body: item.body, external_id: mid || null, handled: true });
    if (c.stage === 'new') await db.from('companies').update({ stage: 'contacted' }).eq('id', c.id);
    log.email = 'отправлено 1';
  } catch (e) {
    await db.from('queue_items').update({ status: 'failed', error: redact((e as Error).message).slice(0, 300) }).eq('id', item.id);
    log.email = 'ошибка: ' + redact((e as Error).message).slice(0, 120);
  }
  await setSetting(db, 'next_email_at', new Date(Date.now() + nextEmailDelayMs()).toISOString());
}

// Если компания ответила или вышла из воронки — follow-up больше не нужен.
async function cancelFollowups(db: SupabaseClient, log: Log) {
  const { data } = await db.from('queue_items').select('id, company:companies(stage, do_not_contact)').eq('status', 'pending').gt('step', 0).limit(500);
  const ids = (data || []).filter((i: any) => i.company && (i.company.do_not_contact || ['replied', 'call', 'deal', 'lost'].includes(i.company.stage))).map((i: any) => i.id);
  if (ids.length) await db.from('queue_items').update({ status: 'skipped', error: 'компания уже ответила' }).in('id', ids);
  log.followupsCancelled = ids.length;
}

async function pullGmail(db: SupabaseClient, log: Log) {
  const gUser = await getSecret(db, 'gmail_user'), gPass = await getSecret(db, 'gmail_pass');
  if (!gUser || !gPass) return;
  if (!(await every(db, 'last_imap_at', 5))) return;
  const since = await getSetting<number>(db, 'imap_last_uid', 0);
  const { mails, lastUid } = await fetchInbox({ user: gUser, pass: gPass }, since);
  let added = 0;
  for (const m of mails) {
    if (!m.from || m.from === gUser.toLowerCase()) continue;
    const { data: c } = await db.from('companies').select('id,name,stage').ilike('email', m.from).limit(1).maybeSingle();
    if (!c) continue;
    const { error } = await db.from('messages').insert({ company_id: c.id, channel: 'email', direction: 'in', subject: m.subject, body: stripQuoted(m.text) || m.text, external_id: 'mail:' + m.messageId, from_label: m.fromName || m.from, created_at: m.date });
    if (!error) {
      added++;
      if (['new', 'contacted'].includes(c.stage)) await db.from('companies').update({ stage: 'replied' }).eq('id', c.id);
      await notifyInbound(db, `Ответ от «${c.name}»`, m.subject || stripQuoted(m.text));
    }
  }
  await setSetting(db, 'imap_last_uid', lastUid);
  log.gmail = `новых ответов: ${added}`;
}

async function pullTelegram(db: SupabaseClient, log: Log) {
  const token = await getSecret(db, 'telegram');
  if (!token) return;
  const offset = await getSetting<number>(db, 'tg_offset', 0);
  const updates = await getUpdates(token, offset);
  let ownerChat = await getSetting<number | null>(db, 'telegram_owner_chat', null);
  let added = 0, maxId = offset - 1;
  for (const u of updates) {
    maxId = Math.max(maxId, u.update_id);
    const m = parseUpdate(u);
    if (!m || !m.text) continue;
    if (m.isStart && !ownerChat) {
      ownerChat = m.chatId;
      await setSetting(db, 'telegram_owner_chat', m.chatId);
      await sendMessage(token, m.chatId, 'Готово! Сюда будут приходить уведомления ELYA. Пересылайте мне ответы клиентов из Telegram — я добавлю их во «Входящие».');
      continue;
    }
    if (m.isStart) continue;
    if (ownerChat && m.chatId === ownerChat && !m.isForward) continue; // это пишет сама владелица боту
    let company: any = null;
    if (m.username) ({ data: company } = await db.from('companies').select('id,name,stage').ilike('telegram', m.username).limit(1).maybeSingle());
    const { error } = await db.from('messages').insert({ company_id: company?.id ?? null, channel: 'telegram', direction: 'in', body: m.text, external_id: `tg:${u.update_id}`, from_label: m.username ? `${m.displayName} (@${m.username})` : m.displayName, created_at: m.date });
    if (!error) {
      added++;
      if (company && ['new', 'contacted'].includes(company.stage)) await db.from('companies').update({ stage: 'replied' }).eq('id', company.id);
      if (!(m.isForward && m.chatId === ownerChat)) await notifyInbound(db, `Telegram: ${m.displayName}`, m.text);
    }
  }
  if (updates.length) await setSetting(db, 'tg_offset', maxId + 1);
  log.telegram = `новых: ${added}`;
}

export async function notionSync(db: SupabaseClient, log: Log, force = false) {
  const token = await getSecret(db, 'notion');
  const dbId = await getSetting<string | null>(db, 'notion_db', null);
  if (!token || !dbId) return;
  if (!force && !(await every(db, 'last_notion_at', 5))) return;
  const lastPush = await getSetting<string>(db, 'notion_last_push', '1970-01-01T00:00:00Z');
  const lastPull = await getSetting<string>(db, 'notion_last_pull', new Date(Date.now() - 3600_000).toISOString());
  const started = new Date().toISOString();
  // Сначала забираем правки из Notion (этап и комментарий).
  const edits = await editedSince(token, dbId, lastPull);
  let pulled = 0;
  for (const e of edits) {
    const { data: c } = await db.from('companies').select('id,stage,comment,updated_at').eq('id', e.elyaId).maybeSingle();
    if (!c || new Date(c.updated_at) > new Date(e.editedAt)) continue;
    const patch: Record<string, unknown> = {};
    if (e.stage && e.stage !== c.stage) patch.stage = e.stage;
    if ((e.comment || '') !== (c.comment || '')) patch.comment = e.comment;
    if (Object.keys(patch).length) { await db.from('companies').update(patch).eq('id', c.id); pulled++; }
  }
  // Потом выгружаем изменённое в ELYA.
  const { data: list } = await db.from('companies').select('*, cohort:cohorts(name)').gt('updated_at', lastPush).order('updated_at').limit(40);
  let pushed = 0;
  for (const c of list || []) {
    const pageId = await upsertPage(token, dbId, c, c.cohort?.name || null);
    if (!c.notion_page_id) await db.from('companies').update({ notion_page_id: pageId }).eq('id', c.id);
    pushed++;
  }
  await setSetting(db, 'notion_last_push', (list?.length ? (list[list.length - 1] as any).updated_at : started));
  await setSetting(db, 'notion_last_pull', started);
  log.notion = `в Notion: ${pushed}, из Notion: ${pulled}`;
}

async function finishAiCalls(db: SupabaseClient, log: Log) {
  const { data: calls } = await db.from('calls').select('*, company:companies(id,name,stage)').eq('mode', 'ai').eq('status', 'in_progress').limit(5);
  if (!calls?.length) return;
  const key = await getSecret(db, 'elevenlabs');
  if (!key) return;
  const p = await getProfile(db);
  for (const call of calls) {
    if (!call.provider_call_id) continue;
    const conv = await getConversation(key, call.provider_call_id).catch(() => null);
    if (!conv || !['done', 'failed'].includes(conv.status)) continue;
    const transcript = transcriptText(conv);
    const minutes = Math.max(1, Math.ceil((conv.metadata?.call_duration_secs || 60) / 60));
    let summary = '', outcome = conv.status === 'failed' ? 'no_answer' : 'talked';
    if (transcript) {
      try {
        const t = await ai(db, `Кратко (2–3 предложения) перескажи итог звонка и следующий шаг. Затем на отдельной строке напиши одно слово-итог: interest, later, refuse или meeting.\n\n${transcript.slice(0, 6000)}`);
        summary = t.trim();
        const verdict = (t.match(/\b(interest|later|refuse|meeting)\b/i)?.[1] || '').toLowerCase();
        if (verdict) outcome = verdict;
      } catch { summary = 'Расшифровка сохранена; резюме не получилось (проверьте Gemini).'; }
    }
    await db.from('calls').update({ status: 'done', transcript, summary, outcome, duration_sec: conv.metadata?.call_duration_secs || null, cost_usd: minutes * p.aiCalls.ratePerMinUsd }).eq('id', call.id);
    const c = call.company;
    if (c) {
      if (wantsStop(transcript)) await stopCompany(db, c.id);
      else if (outcome === 'meeting') await db.from('companies').update({ stage: 'call' }).eq('id', c.id);
      else if (outcome === 'refuse') await db.from('companies').update({ stage: 'lost' }).eq('id', c.id);
      else if (outcome === 'interest' || outcome === 'later') await db.from('companies').update({ stage: 'replied' }).eq('id', c.id);
      if (wantsHuman(transcript)) await db.from('tasks').insert({ company_id: c.id, title: `Перезвонить лично: ${c.name}`, due_at: new Date().toISOString() });
    }
  }
  log.aiCalls = 'проверены';
}

export async function runWorker(db: SupabaseClient) {
  const log: Log = {};
  const steps: [string, (db: SupabaseClient, l: Log) => Promise<void>][] = [
    ['followups', cancelFollowups], ['email', sendEmails], ['gmail', pullGmail], ['telegram', pullTelegram], ['notion', notionSync], ['aiCalls', finishAiCalls],
  ];
  let okAll = true;
  for (const [name, fn] of steps) {
    try { await fn(db, log); } catch (e) { okAll = false; log[name + 'Error'] = redact((e as Error).message).slice(0, 200); }
  }
  await db.from('worker_runs').insert({ ok: okAll, summary: log });
  return { ok: okAll, log };
}

export async function placesUsage(db: SupabaseClient) {
  const p = await getProfile(db);
  const used = await usageGet(db, todayIn(p.timezone).slice(0, 7), 'places');
  return { used, free: p.placesMonthlyFree, stopAt: Math.floor(p.placesMonthlyFree * 0.8), enabled: p.placesEnabled };
}
