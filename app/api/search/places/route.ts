import { body, getOwnerCtx, handler, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { getProfile, getSecret, usageAdd, usageGet } from '@/lib/settings';
import { todayIn } from '@/lib/time';

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const p = await getProfile(db);
  if (!p.placesEnabled) throw new AppError(400, { what: 'Google Places выключен', why: 'Он платный сверх бесплатного лимита, поэтому выключен по умолчанию.', fix: 'Включите его в «Подключениях → Google Maps», если нужно.', actionHref: '/connections#places', actionLabel: 'Подключения' });
  const key = await getSecret(db, 'places');
  if (!key) throw new AppError(400, { what: 'Нет ключа Google Maps', why: 'Ключ не сохранён.', fix: 'Добавьте ключ в «Подключениях».', actionHref: '/connections#places', actionLabel: 'Подключения' });
  const month = todayIn(p.timezone).slice(0, 7);
  const used = await usageGet(db, month, 'places');
  const stopAt = Math.floor(p.placesMonthlyFree * 0.8);
  if (used >= stopAt) throw new AppError(429, { what: `Google Places остановлен: ${used} из ${p.placesMonthlyFree} запросов (80%)`, why: 'ELYA сама останавливается на 80% бесплатного лимита, чтобы не было счёта.', fix: 'Дождитесь следующего месяца или используйте бесплатный поиск OpenStreetMap / импорт CSV.' });
  const { query, city } = await body<{ query: string; city: string }>(req);
  await usageAdd(db, month, 'places', 1);
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.websiteUri' },
    body: JSON.stringify({ textQuery: `${query} ${city}`, languageCode: 'ru', pageSize: 20 }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new AppError(502, { what: `Google ${res.status}: ${j?.error?.message || 'ошибка'}`, why: 'Так ответил Google.', fix: 'Проверьте, что в Google Cloud включён Places API (New) и к проекту привязан платёжный аккаунт.' });
  const places = (j.places || []).map((x: any) => ({ osm_id: 'g:' + x.id, name: x.displayName?.text, address: x.formattedAddress, phone: x.internationalPhoneNumber, website: x.websiteUri, source: 'Google Maps' }));
  return ok({ places, usage: { used: used + 1, free: p.placesMonthlyFree, stopAt } });
});
