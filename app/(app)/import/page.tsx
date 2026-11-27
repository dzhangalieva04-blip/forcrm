'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { api, asApiError, Btn, Card, ErrorBox, useLoad, type ApiError } from '@/components/ui';
import { autoMap, FIELDS, parseCsv, rowsToCompanies, templateCsv, type Field } from '@/lib/csv';

async function readFileRows(f: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(f.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    const data = await readSheet(f);
    return (data as unknown[][]).map((r) => r.map((c) => (c === null || c === undefined ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c)).trim())).filter((r) => r.some(Boolean));
  }
  if (/\.xls$/i.test(f.name)) throw new Error('Старый формат .xls не поддерживается. В Excel: Файл → Сохранить как → «Книга Excel (.xlsx)» или «CSV UTF-8».');
  const buf = await f.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('\uFFFD')) text = new TextDecoder('windows-1251').decode(buf); // старый Excel сохраняет CSV в кодировке 1251
  return parseCsv(text);
}

export default function Import() {
  const [rows, setRows] = useState<string[][] | null>(null);
  const [mapping, setMapping] = useState<(Field | '')[]>([]);
  const [paste, setPaste] = useState('');
  const [cohortId, setCohortId] = useState(''); const [newCohort, setNewCohort] = useState('');
  const [err, setErr] = useState<ApiError | null>(null);
  const [result, setResult] = useState<{ report: any; cohort: { id: string; name: string } } | null>(null);
  const cohorts = useLoad<any>('/api/cohorts');
  const load = (r: string[][]) => { if (!r.length) { setErr({ what: 'Таблица пустая', why: 'Не нашлось ни одной строки.', fix: 'Проверьте файл или вставленный текст.' }); return; } setErr(null); setResult(null); setRows(r); setMapping(autoMap(r[0])); };
  const headers = rows?.[0] || [];
  const body = rows ? rows.slice(1) : [];
  const items = useMemo(() => (rows ? rowsToCompanies(body, mapping) : []), [rows, mapping]); // eslint-disable-line react-hooks/exhaustive-deps
  const noName = !mapping.includes('name');
  const download = () => { const b = new Blob([templateCsv()], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'elya-shablon.csv'; a.click(); URL.revokeObjectURL(a.href); };
  return (
    <div className="stack">
      <h1>Импорт своей базы</h1>
      <Card title="1. Загрузите таблицу">
        <div className="stack">
          <div className="row"><Btn onClick={download}>Скачать шаблон CSV</Btn><small className="muted">Колонки: Компания, Город, Адрес, Сайт, Телефон, WhatsApp, Email, Telegram, Instagram, LinkedIn, Комментарий</small></div>
          <div><label className="f">Файл CSV или Excel (.xlsx)</label><input type="file" accept=".csv,.txt,.xlsx,.xls" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { load(await readFileRows(f)); } catch (x) { setErr({ what: 'Не получилось прочитать файл', why: (x as Error).message, fix: 'Сохраните таблицу как CSV UTF-8 или .xlsx и попробуйте снова.' }); } }} /><div className="hint">Подходит CSV с запятой или точкой с запятой, в том числе сохранённый из Excel.</div></div>
          <div><label className="f">…или вставьте таблицу</label><textarea value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Выделите ячейки в Google Таблицах вместе с заголовками → Ctrl/⌘+C → вставьте сюда" /><Btn disabled={!paste.trim()} onClick={() => load(parseCsv(paste))}>Разобрать вставленное</Btn></div>
        </div>
      </Card>
      <ErrorBox error={err} />
      {rows ? (
        <Card title="2. Проверьте колонки">
          <p className="muted">ELYA сама угадала, что в какой колонке. Если ошиблась — поправьте. Показаны первые 10 строк из {body.length}.</p>
          {noName ? <div className="warnbox">Не выбрана колонка «Компания» — без неё строки не добавятся.</div> : null}
          <div className="scroll"><table>
            <thead><tr>{headers.map((h, i) => <th key={i}><div>{h || `Колонка ${i + 1}`}</div><select value={mapping[i] || ''} onChange={(e) => { const m = [...mapping]; m[i] = e.target.value as Field | ''; setMapping(m); }} style={{ minWidth: 140 }}><option value="">— не загружать —</option>{FIELDS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></th>)}</tr></thead>
            <tbody>{body.slice(0, 10).map((r, i) => <tr key={i}>{headers.map((_, j) => <td key={j}>{r[j]}</td>)}</tr>)}</tbody>
          </table></div>
          <p className="hint">Телефоны приведём к виду +7XXXXXXXXXX. Дубликаты (по телефону, email, сайту) и строки без контактов пропустим.</p>
        </Card>
      ) : null}
      {rows ? (
        <Card title="3. Когорта и импорт">
          <div className="grid g2">
            <div><label className="f">Когорта</label><select value={cohortId} onChange={(e) => setCohortId(e.target.value)}><option value="">+ Новая когорта</option>{(cohorts.data?.cohorts || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            {!cohortId ? <div><label className="f">Название новой когорты</label><input value={newCohort} onChange={(e) => setNewCohort(e.target.value)} placeholder="Например: Стоматологии Алматы · декабрь" /></div> : null}
          </div>
          <div className="sp" />
          <Btn variant="primary" size="big" disabled={noName || (!cohortId && !newCohort.trim())} onClick={async () => { setErr(null); try { setResult(await api('/api/companies', { body: { action: 'import', items, cohort_id: cohortId || undefined, new_cohort: cohortId ? undefined : newCohort } })); cohorts.reload(); } catch (e) { setErr(asApiError(e)); } }}>Импортировать {items.length} строк</Btn>
        </Card>
      ) : null}
      {result ? (
        <Card className="glam" title="Готово">
          <p style={{ fontSize: '1.15rem' }}>Добавлено <b>{result.report.added}</b> · дубликатов {result.report.duplicates} · без контактов {result.report.noContacts}{result.report.noName ? ` · без названия ${result.report.noName}` : ''}</p>
          <Link className="btn primary big" href={`/campaigns/new?cohort=${result.cohort.id}`}>Создать рассылку для когорты «{result.cohort.name}» →</Link>
        </Card>
      ) : null}
    </div>
  );
}
