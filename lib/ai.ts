import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from './errors';
import { GeminiError, generate, geminiHuman, listModels, pickDefaultModel, parseJsonLoose } from './gemini';
import { getProfile, getSecret, setSetting, usageAdd, usageGet } from './settings';
import { todayIn } from './time';

export async function geminiUsage(db: SupabaseClient) {
  const p = await getProfile(db);
  const used = await usageGet(db, todayIn(p.timezone), 'gemini');
  return { used, limit: p.geminiDailyLimit, model: p.geminiModel };
}

// Все обращения к Gemini идут через эту функцию: ключ, модель, дневной лимит, понятные ошибки.
export async function ai(db: SupabaseClient, prompt: string, opts: { json?: boolean; system?: string } = {}): Promise<string> {
  const key = await getSecret(db, 'gemini');
  if (!key) throw new AppError(400, { code: 'no_gemini', what: 'Gemini не подключён', why: 'Без ключа AI не может писать тексты.', fix: 'Добавьте бесплатный ключ из Google AI Studio в «Подключениях». Или напишите текст вручную.', actionLabel: 'Подключить Gemini', actionHref: '/connections#gemini' });
  const p = await getProfile(db);
  const day = todayIn(p.timezone);
  const used = await usageGet(db, day, 'gemini');
  if (used >= p.geminiDailyLimit) throw new AppError(429, { code: 'gemini_limit', what: `Лимит AI на сегодня исчерпан: ${used} из ${p.geminiDailyLimit}`, why: 'ELYA бережёт бесплатную квоту Google, чтобы ключ не заблокировали.', fix: 'Счётчик обнулится в полночь по Алматы. До этого тексты можно писать и править вручную — всё остальное работает. Лимит меняется в «Профиле».', actionLabel: 'Профиль', actionHref: '/profile' });
  let model = p.geminiModel;
  if (!model) {
    try { model = pickDefaultModel(await listModels(key)) || ''; } catch (e) { if (e instanceof GeminiError) throw new AppError(502, geminiHuman(e)); throw e; }
    if (!model) throw new AppError(400, { what: 'Для вашего ключа нет доступных моделей', why: 'Google не вернул ни одной модели с generateContent.', fix: 'Создайте новый ключ в Google AI Studio.' });
    await setSetting(db, 'profile', { ...p, geminiModel: model });
  }
  await usageAdd(db, day, 'gemini', 1);
  try { return await generate({ key, model, prompt, json: opts.json, system: opts.system }); }
  catch (e) { if (e instanceof GeminiError) throw new AppError(502, geminiHuman(e)); throw e; }
}

export async function aiJson<T>(db: SupabaseClient, prompt: string, system?: string): Promise<T> {
  const text = await ai(db, prompt, { json: true, system });
  try { return parseJsonLoose<T>(text); }
  catch { throw new AppError(502, { what: 'Gemini ответил в неожиданном формате', why: 'Модель вернула текст, который не удалось разобрать.', fix: 'Нажмите ещё раз — обычно со второго раза получается. Или выберите другую модель в «Подключениях».' }); }
}
