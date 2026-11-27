'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, asApiError, Badge, Btn, Card, ErrorBox, Meter, toast, useLoad, type ApiError } from '@/components/ui';
import { ALMATY_DISTRICTS, CATEGORIES, CITIES } from '@/lib/categories';
import { buildQuery, CACHE_TTL_MS, cooldownLeft, externalLinks, fetchOverpass, filterDistrict, mergePlaces, OverpassError, searchKey, splitBbox, type Attempt, type Bbox, type Place } from '@/lib/overpass';

type Fail = { attempts: Attempt[]; query: string };
const LS_LAST = 'elya_search_last', LS_CACHE = 'elya_cache:';
const readJson = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || '') as T; } catch { return d; } };

export default function Search() {
  // Состояние формы живёт отдельно от результатов — после «Найти» ничего не сбрасывается.
  const [cityId, setCityId] = useState('almaty');
  const [otherCity, setOtherCity] = useState('');
  const [categoryId, setCategoryId] = useState('dentist');
  const [keyword, setKeyword] = useState('');
  const [district, setDistrict] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false); // защита от двойного клика ещё до перерисовки
  const [progress, setProgress] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [fromCache, setFromCache] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [fail, setFail] = useState<Fail | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [cohortId, setCohortId] = useState(''); const [newCohort, setNewCohort] = useState('');
  const [enrich, setEnrich] = useState<{ done: number; total: number; found: number } | null>(null);
  const [added, setAdded] = useState<{ cohort_id: string; report: any } | null>(null);
  const cohorts = useLoad<any>('/api/cohorts');
  const profile = useLoad<any>('/api/profile');
  const conn = useLoad<any>('/api/connections');
  const city = CITIES.find((c) => c.id === cityId);
  const category = CATEGORIES.find((c) => c.id === categoryId);
  const label = keyword.trim() || category?.label || '';
  const cityLabel = city?.label || otherCity;
  const links = externalLinks(city?.gis || 'almaty', cityLabel, label);
  const places = conn.data?.services?.places;

  useEffect(() => { if (!newCohort && label && cityLabel) setNewCohort(`${label} · ${cityLabel}`); }, [label, cityLabel]); // eslint-disable-line react-hooks/exhaustive-deps

  async function resolveBbox(): Promise<Bbox> {
    if (city) return city.bbox;
    if (!otherCity.trim()) throw new Error('Введите название города');
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=ru&q=${encodeURIComponent(otherCity.trim())}`);
    const j = await r.json();
    if (!j[0]) throw new Error(`Город «${otherCity}» не найден на карте. Проверьте написание.`);
    const [s, n, w, e] = j[0].boundingbox.map(Number);
    return [s, w, n, e];
  }

  async function run() {
    if (busy || lock.current) return;
    lock.current = true;
    try { await doRun(); } finally { lock.current = false; }
  }

  async function doRun() {
    setErr(null); setFail(null); setAdded(null);
    const key = searchKey({ city: cityId === 'other' ? 'other:' + otherCity.trim().toLowerCase() : cityId, category: keyword.trim() ? '' : categoryId, keyword, district });
    const cached = readJson<{ at: number; places: Place[] } | null>(LS_CACHE + key, null);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      setResults(cached.places); setSelected(new Set(cached.places.map((p) => p.osm_id)));
      setFromCache(new Date(cached.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })); return;
    }
    const last = readJson<Record<string, number>>(LS_LAST, {});
    const wait = cooldownLeft(last[key], Date.now());
    if (wait > 0) { setErr({ what: `Подождите ${Math.ceil(wait / 1000)} с`, why: 'Этот же поиск запускали меньше минуты назад. Бесплатные серверы карт банят за частые запросы.', fix: 'Подождите немного или поменяйте категорию/город.' }); return; }
    setBusy(true); setFromCache(null); setResults(null);
    last[key] = Date.now(); localStorage.setItem(LS_LAST, JSON.stringify(last));
    let query = '';
    try {
      const bbox = await resolveBbox();
      const parts = splitBbox(bbox);
      const lists: Place[][] = [];
      for (let i = 0; i < parts.length; i++) {
        setProgress(`Ищем… часть ${i + 1} из ${parts.length} · найдено ${mergePlaces(lists).length}`);
        query = buildQuery({ category: keyword.trim() ? undefined : category, keyword, bbox: parts[i], limit: 150 });
        try {
          const r = await fetchOverpass(query);
          lists.push(r.places);
        } catch (e) {
          if (!(e instanceof OverpassError)) throw e;
          setProgress(`Браузер не достучался до карт — пробуем через сервер (часть ${i + 1})…`);
          const r = await api<{ places: Place[] | null; attempts: Attempt[] }>('/api/search/overpass', { body: { query } }).catch(() => ({ places: null, attempts: [] as Attempt[] }));
          if (!r.places) { setFail({ attempts: [...e.attempts, ...r.attempts], query }); throw null; }
          lists.push(r.places);
        }
      }
      const found = filterDistrict(mergePlaces(lists).map((p) => ({ ...p, city: p.city || cityLabel })), district);
      setResults(found); setSelected(new Set(found.map((p) => p.osm_id)));
      localStorage.setItem(LS_CACHE + key, JSON.stringify({ at: Date.now(), places: found }));
      setProgress(`Готово · найдено ${found.length}`);
    } catch (e) {
      if (e) setErr({ what: 'Поиск не получился', why: (e as Error).message, fix: 'Проверьте город и попробуйте ещё раз, или используйте кнопки ниже.' });
      setProgress('');
    } finally { setBusy(false); }
  }

  async function runGoogle() {
    if (busy || lock.current) return;
    setBusy(true); setErr(null); setFail(null);
    try {
      setProgress('Ищем в Google Maps…');
      const r = await api<{ places: Place[] }>('/api/search/places', { body: { query: label, city: cityLabel } });
      setResults(r.places); setSelected(new Set(r.places.map((p) => p.osm_id))); setProgress(`Готово · найдено ${r.places.length}`); conn.reload();
    } catch (e) { setErr(asApiError(e)); setProgress(''); } finally { setBusy(false); }
  }

  async function addSelected() {
    if (!results) return;
    setErr(null);
    const chosen = results.filter((p) => selected.has(p.osm_id));
    try {
      const r = await api<{ report: any; cohort_id: string; ids: string[] }>('/api/companies', { body: { action: 'bulk', places: chosen, cohort_id: cohortId || undefined, new_cohort: cohortId ? undefined : newCohort, city: cityLabel, category: label, source: chosen[0]?.osm_id?.startsWith('g:') ? 'google' : 'osm' } });
      setAdded({ cohort_id: r.cohort_id, report: r.report });
      toast(`Добавлено ${r.report.added}`);
      cohorts.reload();
      const ids = r.ids;
      let found = 0;
      setEnrich({ done: 0, total: ids.length, found: 0 });
      for (let i = 0; i < ids.length; i += 5) {
        const e = await api<{ results: { found: number }[] }>('/api/enrich', { body: { ids: ids.slice(i, i + 5) } }).catch(() => ({ results: [] }));
        found += e.results.reduce((s, x) => s + (x.found || 0), 0);
        setEnrich({ done: Math.min(ids.length, i + 5), total: ids.length, found });
      }
    } catch (e) { setErr(asApiError(e)); }
  }

  const visible = useMemo(() => results || [], [results]);
  return (
    <div className="stack">
      <h1>Поиск компаний</h1>
      <Card>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); run(); }}>
          <div className="grid g3">
            <div><label className="f">Город</label><select value={cityId} onChange={(e) => setCityId(e.target.value)}>{CITIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}<option value="other">Другой город…</option></select>
              {cityId === 'other' ? <input style={{ marginTop: 6 }} placeholder="Например: Кокшетау" value={otherCity} onChange={(e) => setOtherCity(e.target.value)} /> : null}</div>
            <div><label className="f">Категория ({CATEGORIES.length})</label><select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} disabled={!!keyword.trim()}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
            <div><label className="f">Своя категория / ключевое слово</label><input placeholder="склад, завод, цемент…" value={keyword} onChange={(e) => setKeyword(e.target.value)} /><div className="hint">Если заполнено — ищем по названию, категория не учитывается.</div></div>
          </div>
          <div className="grid g2">
            <div><label className="f">Район (по желанию)</label><input list="districts" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder={cityId === 'almaty' ? 'Например: Бостандыкский' : 'Название района'} /><datalist id="districts">{ALMATY_DISTRICTS.map((d) => <option key={d} value={d} />)}</datalist><div className="hint">В OpenStreetMap район указан не у всех — фильтр может отсеять часть компаний.</div></div>
          </div>
          <div className="row">
            <Btn variant="primary" size="big" type="button" busy={busy} onClick={run}>{busy ? 'Ищем…' : 'Найти (бесплатно, OpenStreetMap)'}</Btn>
            {places?.enabled && places?.connected ? <Btn busy={busy} onClick={runGoogle}>Искать в Google Maps</Btn> : <small className="muted">Google Maps — <Link href="/connections#places">по желанию, платно</Link></small>}
          </div>
          {places?.enabled ? <div><small>Google Places в этом месяце: {places.used} из {places.free} (автостоп на {places.stopAt})</small><Meter value={places.used} max={places.stopAt || 1} /></div> : null}
          {progress ? <p aria-live="polite"><span className="spark" /> {progress}{enrich ? ` · проверяем сайты ${enrich.done}/${enrich.total}` : ''}</p> : null}
        </form>
      </Card>
      <ErrorBox error={err} />
      {fail ? (
        <div className="err">
          <h3>Карты OpenStreetMap сейчас не отвечают</h3>
          <p>Это бесплатные серверы, они часто перегружены. Что ответил каждый:</p>
          <ul>{fail.attempts.map((a, i) => <li key={i}><span className="mono">{a.server}</span> — {a.result}</li>)}</ul>
          <p>Что сделать: попробуйте через пару минут или используйте другой путь:</p>
          <div className="row"><a className="btn primary" href={links.gis} target="_blank" rel="noreferrer">Открыть в 2ГИС</a><a className="btn soft" href={links.yandex} target="_blank" rel="noreferrer">Открыть в Яндекс Картах</a><Link className="btn soft" href="/import">Импортировать список (CSV)</Link></div>
        </div>
      ) : null}
      {results ? (
        <Card title={`Найдено: ${visible.length}`} right={fromCache ? <Badge tone="off">из кэша, сохранено в {fromCache}</Badge> : null}>
          {!visible.length ? <div className="stack"><p>Ничего не нашлось. В OpenStreetMap могут быть не все компании.</p><div className="row"><a className="btn soft" href={links.gis} target="_blank" rel="noreferrer">Открыть в 2ГИС</a><a className="btn soft" href={links.yandex} target="_blank" rel="noreferrer">Открыть в Яндекс Картах</a><Link className="btn soft" href="/import">Импортировать CSV</Link></div></div> : (
            <div className="stack">
              <div className="row"><Btn size="small" onClick={() => setSelected(new Set(visible.map((p) => p.osm_id)))}>Выбрать все</Btn><Btn size="small" onClick={() => setSelected(new Set())}>Снять все</Btn><small>Выбрано: {selected.size}</small></div>
              <div className="scroll" style={{ maxHeight: 420 }}><table><thead><tr><th></th><th>Название</th><th>Телефон</th><th>Сайт / email</th><th>Адрес</th></tr></thead><tbody>
                {visible.map((p) => <tr key={p.osm_id}><td><input type="checkbox" checked={selected.has(p.osm_id)} onChange={(e) => { const s = new Set(selected); if (e.target.checked) s.add(p.osm_id); else s.delete(p.osm_id); setSelected(s); }} aria-label={p.name} /></td><td>{p.name}</td><td>{p.phone || '—'}</td><td>{p.website || p.email || '—'}</td><td className="hint">{[p.district, p.address].filter(Boolean).join(', ') || '—'}</td></tr>)}
              </tbody></table></div>
              <div className="grid g2">
                <div><label className="f">В какую когорту</label><select value={cohortId} onChange={(e) => setCohortId(e.target.value)}><option value="">+ Новая когорта</option>{(cohorts.data?.cohorts || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                {!cohortId ? <div><label className="f">Название новой когорты</label><input value={newCohort} onChange={(e) => setNewCohort(e.target.value)} /></div> : null}
              </div>
              <Btn variant="primary" disabled={!selected.size} onClick={addSelected}>Добавить выбранные ({selected.size}) и проверить их сайты</Btn>
              {enrich ? <div><small>Проверяем сайты {enrich.done}/{enrich.total} · найдено новых контактов: {enrich.found} (только публичные, источник отмечается в карточке)</small><Meter value={enrich.done} max={enrich.total || 1} /></div> : null}
              {added ? <div className="note stack"><div>Добавлено {added.report.added} · дубликатов {added.report.duplicates} · без контактов {added.report.noContacts}</div><Link className="btn primary big" href={`/campaigns/new?cohort=${added.cohort_id}`}>Создать рассылку для этой когорты →</Link></div> : null}
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}
