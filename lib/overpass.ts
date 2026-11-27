import type { Category } from './categories';

export const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

export type Bbox = [number, number, number, number];

export function splitBbox(b: Bbox): Bbox[] {
  const [s, w, n, e] = b;
  const mLat = +((s + n) / 2).toFixed(5), mLon = +((w + e) / 2).toFixed(5);
  return [[s, w, mLat, mLon], [s, mLon, mLat, e], [mLat, w, n, mLon], [mLat, mLon, n, e]];
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function buildQuery(opts: { category?: Category; keyword?: string; bbox: Bbox; limit?: number }): string {
  const bb = opts.bbox.join(',');
  const parts: string[] = [];
  if (opts.category) for (const [k, v] of opts.category.tags) parts.push(`nwr["${esc(k)}"="${esc(v)}"]["name"](${bb});`);
  if (opts.keyword && opts.keyword.trim()) parts.push(`nwr["name"~"${esc(escRe(opts.keyword.trim()))}",i](${bb});`);
  return `[out:json][timeout:25];(${parts.join('')});out tags center ${opts.limit ?? 150};`;
}

export type Place = {
  osm_id: string; name: string; category?: string;
  phone?: string; website?: string; email?: string; whatsapp?: string; telegram?: string; instagram?: string;
  address?: string; district?: string; city?: string; lat?: number; lon?: number;
};

type El = { type: string; id: number; tags?: Record<string, string>; lat?: number; lon?: number; center?: { lat: number; lon: number } };

export function parseElements(elements: El[]): Place[] {
  const out: Place[] = [];
  for (const el of elements || []) {
    const t = el.tags || {};
    const name = t.name || t['name:ru'] || t.brand;
    if (!name) continue;
    const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ');
    out.push({
      osm_id: `${el.type}/${el.id}`, name,
      phone: t.phone || t['contact:phone'] || t['contact:mobile'],
      website: t.website || t['contact:website'] || t.url,
      email: t.email || t['contact:email'],
      whatsapp: t['contact:whatsapp'],
      telegram: t['contact:telegram'],
      instagram: t['contact:instagram'],
      address: street || t['addr:full'] || undefined,
      district: t['addr:district'] || t['addr:suburb'] || undefined,
      city: t['addr:city'],
      lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon,
    });
  }
  return out;
}

export type Attempt = { server: string; result: string };
export class OverpassError extends Error {
  attempts: Attempt[];
  constructor(attempts: Attempt[]) { super('Ни один сервер OpenStreetMap не ответил'); this.attempts = attempts; }
}

const host = (u: string) => { try { return new URL(u).host; } catch { return u; } };

export async function fetchOverpass(query: string, opts: { fetchImpl?: typeof fetch; timeoutMs?: number; mirrors?: string[] } = {}) {
  const f = opts.fetchImpl || fetch;
  const attempts: Attempt[] = [];
  for (const url of opts.mirrors || MIRRORS) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 15000);
    try {
      const res = await f(url, {
        method: 'POST', redirect: 'follow', signal: ctl.signal,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', Accept: 'application/json, */*;q=0.8' },
        body: 'data=' + encodeURIComponent(query),
      });
      if (!res.ok) { attempts.push({ server: host(url), result: `${res.status} ${res.statusText || ''}`.trim() }); continue; }
      const text = await res.text();
      let json: { elements?: El[]; remark?: string };
      try { json = JSON.parse(text); } catch { attempts.push({ server: host(url), result: 'ответ не в формате JSON (сервер перегружен)' }); continue; }
      if (json.remark && /runtime error|timeout|out of memory/i.test(json.remark) && !(json.elements || []).length) {
        attempts.push({ server: host(url), result: 'сервер не успел: ' + json.remark.slice(0, 80) }); continue;
      }
      return { places: parseElements(json.elements || []), server: host(url), attempts };
    } catch (e) {
      const aborted = (e as Error)?.name === 'AbortError';
      attempts.push({ server: host(url), result: aborted ? `нет ответа за ${Math.round((opts.timeoutMs ?? 15000) / 1000)} с` : 'ошибка сети (сервер недоступен или заблокирован)' });
    } finally { clearTimeout(timer); }
  }
  throw new OverpassError(attempts);
}

export function mergePlaces(lists: Place[][]): Place[] {
  const m = new Map<string, Place>();
  for (const l of lists) for (const p of l) if (!m.has(p.osm_id)) m.set(p.osm_id, p);
  return [...m.values()];
}

export function filterDistrict(places: Place[], district?: string): Place[] {
  const d = (district || '').trim().toLowerCase().replace(/ский( район)?$/, '');
  if (!d) return places;
  return places.filter((p) => `${p.district || ''} ${p.address || ''}`.toLowerCase().includes(d));
}

// Защита бесплатных серверов: один и тот же поиск не чаще раза в минуту.
export const SEARCH_COOLDOWN_MS = 60_000;
export function searchKey(p: { city: string; category?: string; keyword?: string; district?: string }) {
  return [p.city, p.category || '', (p.keyword || '').trim().toLowerCase(), (p.district || '').trim().toLowerCase()].join('|');
}
export function cooldownLeft(lastRun: number | undefined, now: number): number {
  if (!lastRun) return 0;
  return Math.max(0, SEARCH_COOLDOWN_MS - (now - lastRun));
}
export const CACHE_TTL_MS = 24 * 3600_000;

export function externalLinks(cityGis: string, cityLabel: string, query: string) {
  const q = encodeURIComponent(query);
  return {
    gis: `https://2gis.kz/${cityGis}/search/${q}`,
    yandex: `https://yandex.kz/maps/?text=${encodeURIComponent(query + ' ' + cityLabel)}`,
  };
}
