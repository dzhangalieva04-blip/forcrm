'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api, asApiError, Badge, Empty, ErrorBox, toast, useLoad, type ApiError } from '@/components/ui';
import { STAGES, stageLabel } from '@/lib/stages';

export default function Contacts() {
  const [view, setView] = useState<'board' | 'list'>('board');
  const [cohort, setCohort] = useState('');
  const [q, setQ] = useState('');
  const cohorts = useLoad<any>('/api/cohorts');
  const { data, error, reload, setData } = useLoad<any>(`/api/companies?cohort=${cohort}&q=${encodeURIComponent(q)}`);
  const [err, setErr] = useState<ApiError | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const list = (data?.companies || []) as any[];
  const move = async (id: string, stage: string) => {
    setData({ companies: list.map((c) => (c.id === id ? { ...c, stage } : c)) });
    try { await api('/api/companies', { body: { action: 'stage', id, stage } }); toast('Этап: ' + stageLabel(stage)); } catch (e) { setErr(asApiError(e)); reload(); }
  };
  return (
    <div className="stack">
      <div className="row between"><h1>Контакты</h1><div className="tabs"><button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>Воронка</button><button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>Список</button></div></div>
      <div className="grid g2">
        <select value={cohort} onChange={(e) => setCohort(e.target.value)} aria-label="Когорта"><option value="">Все когорты</option>{(cohorts.data?.cohorts || []).map((c: any) => <option key={c.id} value={c.id}>{c.name} ({c.count})</option>)}</select>
        <input placeholder="Поиск по названию, телефону, email" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ErrorBox error={error || err} onRetry={reload} />
      {data && !list.length ? <Empty title="Пока пусто" text="Импортируйте свою таблицу или найдите компании на карте." action={{ label: 'Импортировать', href: '/import' }} /> : null}
      {list.length && view === 'board' ? (
        <div className="kanban">{STAGES.map((s) => {
          const col = list.filter((c) => c.stage === s.id);
          return (
            <div key={s.id} className={`col ${over === s.id ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(s.id); }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); if (id) move(id, s.id); }}>
              <h3>{s.label}<small>{col.length}</small></h3>
              {col.slice(0, 100).map((c) => (
                <div key={c.id} className="kcard" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', c.id)}>
                  <Link href={`/contacts/${c.id}`}>{c.name}</Link>
                  <div className="hint">{[c.district, c.phone || c.email].filter(Boolean).join(' · ')}</div>
                  {c.do_not_contact ? <Badge tone="err">не писать</Badge> : null}
                  <select aria-label="Сменить этап" value={c.stage} onChange={(e) => move(c.id, e.target.value)} style={{ marginTop: 6, minHeight: 34, padding: '4px 8px' }}>{STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                </div>
              ))}
            </div>
          );
        })}</div>
      ) : null}
      {list.length && view === 'list' ? (
        <div className="card scroll"><table><thead><tr><th>Компания</th><th>Этап</th><th>Телефон</th><th>Email</th><th>Район</th></tr></thead><tbody>
          {list.map((c) => <tr key={c.id}><td><Link href={`/contacts/${c.id}`}>{c.name}</Link></td><td>{stageLabel(c.stage)}</td><td>{c.phone || '—'}</td><td>{c.email || '—'}</td><td>{c.district || '—'}</td></tr>)}
        </tbody></table></div>
      ) : null}
    </div>
  );
}
