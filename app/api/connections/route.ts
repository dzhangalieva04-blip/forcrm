import { body, getCtx, getOwnerCtx, handler, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { buildInfo, checkEnv } from '@/lib/env';
import { checkKeyFormat, GeminiError, geminiHuman, listModels, pickDefaultModel } from '@/lib/gemini';
import { verifyGmail } from '@/lib/mailer';
import { deleteWebhook, getMe } from '@/lib/telegram';
import { createDatabase, notionMe, pageIdFromUrl } from '@/lib/notion';
import { elevenUser } from '@/lib/elevenlabs';
import { deleteSecret, getProfile, getSecret, getSetting, secretsMeta, setSecret, setSetting, usageGet } from '@/lib/settings';
import { notionSync, placesUsage } from '@/lib/worker';
import { todayIn } from '@/lib/time';
import { redact } from '@/lib/crypto';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const SERVICE_SECRETS: Record<string, string[]> = {
  gemini: ['gemini'], gmail: ['gmail_user', 'gmail_pass'], telegram: ['telegram'], notion: ['notion'], places: ['places'], elevenlabs: ['elevenlabs'],
};

export const GET = handler(async () => {
  const c = await getCtx();
  const base = { build: buildInfo(), env: checkEnv().map(({ id, label, ok, found, required }) => ({ id, label, ok, found, required })) };
  if (c.demo) return ok({ ...base, demo: true, services: {}, worker: null });
  const db = c.db;
  const meta = await secretsMeta(db);
  const p = await getProfile(db);
  const [{ data: run }, gemUsed, places, tgChat, notionDb, health] = await Promise.all([
    db.from('worker_runs').select('ran_at,ok,summary').order('ran_at', { ascending: false }).limit(1).maybeSingle(),
    usageGet(db, todayIn(p.timezone), 'gemini'),
    placesUsage(db),
    getSetting<number | null>(db, 'telegram_owner_chat', null),
    getSetting<string | null>(db, 'notion_db', null),
    db.rpc('elya_health'),
  ]);
  const last = run?.ran_at ? new Date(run.ran_at).getTime() : 0;
  const m = (k: string) => (meta[k] ? { connected: true, last4: meta[k].last4, updated_at: meta[k].updated_at } : { connected: false });
  return ok({
    ...base, demo: false,
    worker: { lastRun: run?.ran_at || null, fresh: !!last && Date.now() - last < 3 * 60_000, summary: run?.summary || null, cronJob: health.data?.cron_job ?? false, lastHttp: health.data?.last_http ?? null },
    services: {
      gemini: { ...m('gemini'), model: p.geminiModel, usage: { used: gemUsed, limit: p.geminiDailyLimit } },
      gmail: { ...m('gmail_pass'), user: meta.gmail_user ? '••••' + (meta.gmail_user.last4 || '') : null },
      telegram: { ...m('telegram'), ownerLinked: !!tgChat, bot: await getSetting<string | null>(db, 'telegram_bot', null) },
      notion: { ...m('notion'), dbReady: !!notionDb },
      places: { ...m('places'), ...places },
      elevenlabs: { ...m('elevenlabs'), voiceReady: !!p.aiCalls.voiceId, consentAt: p.aiCalls.consentAt },
      telephony: { connected: !!p.aiCalls.phoneNumberId, provider: p.aiCalls.provider, phoneNumberId: p.aiCalls.phoneNumberId ? '••••' + p.aiCalls.phoneNumberId.slice(-4) : '' },
      aiCalls: { enabled: p.aiCalls.enabled },
    },
  });
});

const fail502 = (what: string, e: unknown, fix: string) => new AppError(502, { what, why: redact((e as Error).message || String(e)).slice(0, 250), fix });

async function check(db: any, service: string, v: Record<string, string>) {
  switch (service) {
    case 'gemini': {
      const key = (v.key || '').trim();
      const fmt = checkKeyFormat(key);
      if (fmt) throw new AppError(400, { what: 'Ключ Gemini не подходит по формату', why: fmt, fix: 'Google AI Studio → Get API key → скопируйте ключ целиком. Новые ключи начинаются с «AQ.» — это нормально.' });
      try {
        const models = await listModels(key);
        if (!models.length) throw new AppError(400, { what: 'Ключ принят, но моделей нет', why: 'Google не вернул моделей с generateContent.', fix: 'Создайте новый ключ в Google AI Studio.' });
        return { models, model: pickDefaultModel(models) };
      } catch (e) { if (e instanceof GeminiError) throw new AppError(400, geminiHuman(e)); throw e; }
    }
    case 'gmail': {
      try { await verifyGmail({ user: v.user, pass: v.pass }); } catch (e) { throw fail502('Gmail не принял вход', e, 'Нужен не обычный пароль, а «пароль приложения»: myaccount.google.com → Безопасность → Двухэтапная аутентификация (включить) → Пароли приложений → создать → скопировать 16 букв.'); }
      return {};
    }
    case 'telegram': {
      try { const me = await getMe(v.token); await deleteWebhook(v.token); return { bot: me.username }; } catch (e) { throw fail502('Telegram не принял токен', e, 'Откройте @BotFather → /mybots → ваш бот → API Token → скопируйте токен целиком.'); }
    }
    case 'notion': {
      try { await notionMe(v.token); } catch (e) { throw fail502('Notion не принял ключ', e, 'notion.so/profile/integrations → ваша интеграция → Internal Integration Secret → Show → Copy.'); }
      return {};
    }
    case 'elevenlabs': {
      try { await elevenUser(v.key); } catch (e) { throw fail502('ElevenLabs не принял ключ', e, 'elevenlabs.io → Developers → API Keys → Create → скопируйте ключ. Дайте ему доступ к Voices и Conversational AI.'); }
      return {};
    }
    case 'places': {
      const res = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': v.key, 'X-Goog-FieldMask': 'places.id' }, body: JSON.stringify({ textQuery: 'кафе Алматы', pageSize: 1 }) });
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new AppError(400, { what: `Google ${res.status}: ${j?.error?.message || 'ошибка'}`, why: 'Так ответил Google.', fix: 'В Google Cloud включите Places API (New) и привяжите платёжный аккаунт.' }); }
      return {};
    }
    default: throw new AppError(400, { what: 'Неизвестный сервис', why: service, fix: 'Обновите страницу.' });
  }
}

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const b = await body<any>(req);
  const p = await getProfile(db);
  switch (b.action) {
    case 'save': {
      const v: Record<string, string> = Object.fromEntries(Object.entries(b.values || {}).map(([k, x]) => [k, String(x ?? '').trim()]));
      if (b.service === 'telephony') {
        if (!v.phoneNumberId) throw new AppError(400, { what: 'Вставьте ID номера', why: 'Без него не с чего звонить.', fix: 'ElevenLabs → Phone Numbers → ваш номер → скопируйте ID.' });
        await setSetting(db, 'profile', { ...p, aiCalls: { ...p.aiCalls, phoneNumberId: v.phoneNumberId, provider: v.provider === 'sip' ? 'sip' : 'twilio' } });
        return ok({ ok: true });
      }
      const extra = await check(db, b.service, v);
      if (b.service === 'gemini') { await setSecret(db, 'gemini', v.key); await setSetting(db, 'profile', { ...p, geminiModel: (extra as any).model || '' }); }
      if (b.service === 'gmail') { await setSecret(db, 'gmail_user', v.user); await setSecret(db, 'gmail_pass', v.pass.replace(/\s+/g, '')); if (!p.ownEmail) await setSetting(db, 'profile', { ...p, ownEmail: v.user }); }
      if (b.service === 'telegram') { await setSecret(db, 'telegram', v.token); await setSetting(db, 'telegram_bot', (extra as any).bot); }
      if (b.service === 'notion') { await setSecret(db, 'notion', v.token); if (v.pageUrl) await setSetting(db, 'notion_page', pageIdFromUrl(v.pageUrl)); }
      if (b.service === 'elevenlabs') await setSecret(db, 'elevenlabs', v.key);
      if (b.service === 'places') await setSecret(db, 'places', v.key);
      return ok({ ok: true, ...extra });
    }
    case 'test': {
      const names = SERVICE_SECRETS[b.service] || [];
      const vals: Record<string, string> = {};
      for (const n of names) { const s = await getSecret(db, n); if (!s) throw new AppError(400, { what: 'Сначала сохраните ключ', why: 'Ключ не найден.', fix: 'Вставьте ключ и нажмите «Сохранить и проверить».' }); vals[n] = s; }
      const map: Record<string, Record<string, string>> = { gemini: { key: vals.gemini }, gmail: { user: vals.gmail_user, pass: vals.gmail_pass }, telegram: { token: vals.telegram }, notion: { token: vals.notion }, elevenlabs: { key: vals.elevenlabs }, places: { key: vals.places } };
      const extra = await check(db, b.service, map[b.service]);
      return ok({ ok: true, ...extra });
    }
    case 'delete': {
      for (const n of SERVICE_SECRETS[b.service] || []) await deleteSecret(db, n);
      if (b.service === 'telegram') { await setSetting(db, 'telegram_owner_chat', null); await setSetting(db, 'tg_offset', 0); }
      return ok({ ok: true });
    }
    case 'models': {
      const key = await getSecret(db, 'gemini');
      if (!key) throw new AppError(400, { what: 'Gemini не подключён', why: 'Нет ключа.', fix: 'Вставьте ключ.' });
      try { const models = await listModels(key); return ok({ models, current: p.geminiModel, suggested: pickDefaultModel(models) }); }
      catch (e) { if (e instanceof GeminiError) throw new AppError(400, geminiHuman(e)); throw e; }
    }
    case 'setModel': await setSetting(db, 'profile', { ...p, geminiModel: String(b.model || '') }); return ok({ ok: true });
    case 'placesEnable': await setSetting(db, 'profile', { ...p, placesEnabled: !!b.enabled, placesMonthlyFree: Number(b.free) || p.placesMonthlyFree }); return ok({ ok: true });
    case 'aiEnable': {
      if (b.enabled && !(await getSecret(db, 'elevenlabs'))) throw new AppError(400, { what: 'Сначала подключите ElevenLabs', why: 'AI-звонки работают через него.', fix: 'Вставьте ключ ElevenLabs выше.' });
      await setSetting(db, 'profile', { ...p, aiCalls: { ...p.aiCalls, enabled: !!b.enabled, budgetUsd: b.budgetUsd !== undefined ? Number(b.budgetUsd) : p.aiCalls.budgetUsd } });
      return ok({ ok: true });
    }
    case 'notionSetup': {
      const token = await getSecret(db, 'notion');
      const page = await getSetting<string | null>(db, 'notion_page', null);
      if (!token || !page) throw new AppError(400, { what: 'Нужны ключ Notion и ссылка на страницу', why: 'Не знаю, где создать базу.', fix: 'Сохраните ключ и ссылку на страницу выше.' });
      try { const id = await createDatabase(token, page); await setSetting(db, 'notion_db', id); await setSetting(db, 'notion_last_push', '1970-01-01T00:00:00Z'); return ok({ ok: true }); }
      catch (e) { throw fail502('Notion не дал создать базу', e, 'Откройте страницу в Notion → ⋯ (справа сверху) → Connections → добавьте вашу интеграцию. Потом нажмите ещё раз.'); }
    }
    case 'notionSync': { const log: Record<string, unknown> = {}; await notionSync(db, log, true); return ok({ ok: true, log }); }
    default: throw new AppError(400, { what: 'Неизвестное действие', why: String(b.action), fix: 'Обновите страницу.' });
  }
});
