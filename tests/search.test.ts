import { describe, expect, it, vi } from 'vitest';
import { CATEGORIES, CITIES } from '@/lib/categories';
import { buildQuery, cooldownLeft, externalLinks, fetchOverpass, filterDistrict, MIRRORS, OverpassError, searchKey, splitBbox } from '@/lib/overpass';

describe('поиск компаний', () => {
  it('не меньше 50 категорий и 10 городов', () => {
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(CATEGORIES.length);
    expect(CITIES.map((c) => c.label)).toEqual(['Алматы', 'Астана', 'Шымкент', 'Караганда', 'Актобе', 'Актау', 'Тараз', 'Атырау', 'Павлодар', 'Усть-Каменогорск']);
  });
  it('лёгкие запросы: простые tag=value без регулярок, лимит, out tags', () => {
    const q = buildQuery({ category: CATEGORIES.find((c) => c.id === 'dentist')!, bbox: [43, 76, 44, 77], limit: 150 });
    expect(q).toContain('nwr["amenity"="dentist"]');
    expect(q).not.toContain('~');
    expect(q).toContain('out tags center 150');
  });
  it('своё ключевое слово ищет по названию', () => {
    expect(buildQuery({ keyword: 'склад', bbox: [1, 2, 3, 4] })).toContain('["name"~"склад",i]');
  });
  it('город делится на 4 части', () => {
    const p = splitBbox([43, 76, 44, 78]);
    expect(p).toHaveLength(4);
    expect(p[0]).toEqual([43, 76, 43.5, 77]);
  });
  it('перебирает зеркала и сообщает, кто что ответил', async () => {
    let i = 0;
    const f = vi.fn(async (url: string, init: any) => {
      i++;
      if (i === 1) return new Response('', { status: 406, statusText: 'Not Acceptable' });
      if (i === 2) { const e = new Error('aborted'); e.name = 'AbortError'; throw e; }
      expect(String(init.body)).toContain('data=');
      return new Response(JSON.stringify({ elements: [{ type: 'node', id: 1, tags: { name: 'Dent', phone: '+7 701 000 00 00', 'addr:district': 'Бостандыкский район' } }] }), { status: 200 });
    });
    const r = await fetchOverpass('[out:json];', { fetchImpl: f as any });
    expect(r.places[0].name).toBe('Dent');
    expect(r.attempts.map((a) => a.result)).toEqual(['406 Not Acceptable', 'нет ответа за 15 с']);
    expect(r.server).toBe(new URL(MIRRORS[2]).host);
  });
  it('если все зеркала упали — ошибка со списком причин', async () => {
    const f = vi.fn(async () => new Response('', { status: 504, statusText: 'Gateway Timeout' }));
    const e = await fetchOverpass('[out:json];', { fetchImpl: f as any }).catch((x) => x);
    expect(e).toBeInstanceOf(OverpassError);
    expect(e.attempts).toHaveLength(MIRRORS.length);
  });
  it('один и тот же поиск — не чаще раза в минуту', () => {
    const k = searchKey({ city: 'almaty', category: 'dentist' });
    expect(cooldownLeft(1000, 1000 + 30_000)).toBe(30_000);
    expect(cooldownLeft(1000, 1000 + 61_000)).toBe(0);
    expect(k).not.toBe(searchKey({ city: 'almaty', category: 'school' }));
  });
  it('фильтр по району и ссылки-выходы', () => {
    const p = [{ osm_id: '1', name: 'A', district: 'Бостандыкский район' }, { osm_id: '2', name: 'B', address: 'Абая 1' }];
    expect(filterDistrict(p, 'Бостандыкский')).toHaveLength(1);
    const l = externalLinks('almaty', 'Алматы', 'Стоматологии');
    expect(l.gis).toContain('2gis.kz/almaty/search/');
    expect(l.yandex).toContain('yandex');
  });
});
