import { body, getCtx, handler, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { fetchOverpass, OverpassError } from '@/lib/overpass';

export const maxDuration = 60;

// Запасной путь: основной поиск идёт из браузера. Сюда — только если браузер не смог.
export const POST = handler(async (req: Request) => {
  await getCtx();
  const { query } = await body<{ query: string }>(req);
  if (!query || query.length > 4000 || !query.startsWith('[out:json]')) throw new AppError(400, { what: 'Неверный запрос поиска', why: 'Запрос пустой или слишком длинный.', fix: 'Обновите страницу и попробуйте снова.' });
  const withUa: typeof fetch = (url, init) => fetch(url, { ...init, headers: { ...(init?.headers || {}), 'User-Agent': 'ELYA-CRM/3 (personal outreach CRM; low volume)', Referer: 'https://elya.app' } });
  try {
    const r = await fetchOverpass(query, { fetchImpl: withUa, timeoutMs: 12000 });
    return ok({ places: r.places, server: r.server + ' (через сервер)', attempts: r.attempts });
  } catch (e) {
    if (e instanceof OverpassError) return ok({ places: null, attempts: e.attempts.map((a) => ({ ...a, server: a.server + ' (через сервер)' })) });
    throw e;
  }
});
