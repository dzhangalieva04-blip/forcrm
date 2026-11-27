'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { api, asApiError, Badge, Btn, Card, copyText, Empty, ErrorBox, Modal, toast, useLoad, type ApiError } from '@/components/ui';
import { AI_VERDICTS, STAGES, stageLabel } from '@/lib/stages';
import { CHANNELS } from '@/lib/templates';
import { fmtDateTime } from '@/lib/time';

function AddReply({ onDone }: { onDone: () => void }) {
  const [q, setQ] = useState(''); const [company, setCompany] = useState<any>(null);
  const [ch, setCh] = useState('whatsapp'); const [text, setText] = useState('');
  const [err, setErr] = useState<ApiError | null>(null);
  const found = useLoad<any>(q.length >= 2 ? `/api/companies?q=${encodeURIComponent(q)}&limit=8` : null);
  return (
    <div className="stack">
      <div><label className="f">Компания</label>{company ? <div className="row"><b>{company.name}</b><button className="btn ghost small" onClick={() => setCompany(null)}>другая</button></div> : <><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Начните вводить название или телефон" />{(found.data?.companies || []).map((c: any) => <button key={c.id} className="btn ghost small" style={{ margin: 4 }} onClick={() => setCompany(c)}>{c.name}</button>)}</>}</div>
      <div><label className="f">Откуда ответ</label><select value={ch} onChange={(e) => setCh(e.target.value)}>{Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
      <div><label className="f">Текст ответа</label><textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Скопируйте ответ из WhatsApp / Instagram и вставьте сюда" /></div>
      <Btn variant="primary" disabled={!text.trim()} onClick={async () => { setErr(null); try { await api('/api/inbox', { body: { action: 'add', company_id: company?.id, channel: ch, text } }); toast('Ответ добавлен'); onDone(); } catch (e) { setErr(asApiError(e)); } }}>Добавить ответ</Btn>
      <ErrorBox error={err} />
    </div>
  );
}

function Inbox() {
  const sp = useSearchParams();
  const [adding, setAdding] = useState(sp.get('add') === '1');
  const { data, error, reload } = useLoad<any>('/api/inbox');
  const [err, setErr] = useState<ApiError | null>(null);
  const [ai, setAi] = useState<Record<string, any>>({});
  const msgs = (data?.messages || []) as any[];
  const post = async (b: any, msg: string) => { setErr(null); try { const r = await api('/api/inbox', { body: b }); if (msg) toast(msg); return r; } catch (e) { setErr(asApiError(e)); return null; } };
  return (
    <div className="stack">
      <div className="row between"><h1>Входящие</h1><Btn variant="primary" onClick={() => setAdding(true)}>Добавить ответ</Btn></div>
      <p className="muted">Ответы из Gmail и Telegram-бота появляются сами (раз в 1–5 минут). Ответы из WhatsApp и Instagram — вставьте кнопкой «Добавить ответ».</p>
      <ErrorBox error={error || err} onRetry={reload} />
      {data && !msgs.length ? <Empty title="Ответов пока нет" text="Когда компании ответят, они появятся здесь." action={{ label: 'Добавить ответ вручную', onClick: () => setAdding(true) }} /> : null}
      {msgs.map((m) => {
        const s = ai[m.id] || (m.ai_stage ? { verdict: m.ai_stage, label: (AI_VERDICTS as any)[m.ai_stage]?.label, stage: (AI_VERDICTS as any)[m.ai_stage]?.stage, draft: m.ai_draft } : null);
        return (
          <Card key={m.id} className={m.handled ? '' : 'glam'} title={<span className="row">{m.company ? <Link href={`/contacts/${m.company.id}`}>{m.company.name}</Link> : (m.from_label || 'Неизвестный отправитель')} <Badge>{CHANNELS[m.channel]?.label || m.channel}</Badge>{m.handled ? <Badge tone="off">разобрано</Badge> : <Badge tone="warn">новое</Badge>}</span>} right={<small>{fmtDateTime(m.created_at)}</small>}>
            {m.subject ? <p><b>{m.subject}</b></p> : null}
            <div className="pre">{m.body}</div>
            {m.company ? <p className="hint">Сейчас этап: {stageLabel(m.company.stage)}</p> : <p className="hint">Не удалось понять, от какой компании это сообщение. Откройте компанию и добавьте ей Telegram-ник — следующие ответы привяжутся сами.</p>}
            {s ? (
              <div className="note stack">
                <div>Gemini предлагает: <b>{s.label}</b> → этап «{stageLabel(s.stage)}»</div>
                {s.draft ? <><div className="pre">{s.draft}</div><Btn size="small" onClick={() => copyText(s.draft)}>Скопировать черновик</Btn></> : null}
              </div>
            ) : null}
            <div className="row" style={{ marginTop: 10 }}>
              <Btn onClick={async () => { const r = await post({ action: 'classify', id: m.id }, ''); if (r) setAi({ ...ai, [m.id]: r }); }}>{s ? 'Спросить AI ещё раз' : 'AI: этап и черновик ответа'}</Btn>
              {m.company ? <select aria-label="Поставить этап" defaultValue="" onChange={async (e) => { if (e.target.value && (await post({ action: 'apply', id: m.id, stage: e.target.value, later: s?.verdict === 'later' }, 'Этап обновлён'))) reload(); }}><option value="">{s ? `Применить: «${stageLabel(s.stage)}» или выбрать…` : 'Поставить этап…'}</option>{STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select> : null}
              {!m.handled ? <Btn variant="ghost" onClick={async () => { if (await post({ action: 'handled', id: m.id }, 'Отмечено')) reload(); }}>Разобрано</Btn> : null}
              {m.company ? <Btn variant="danger" onClick={async () => { if (confirm('Больше не писать этой компании?') && (await post({ action: 'stop', id: m.id }, 'В стоп-листе'))) reload(); }}>Не писать больше</Btn> : null}
            </div>
          </Card>
        );
      })}
      <Modal open={adding} onClose={() => setAdding(false)} title="Добавить ответ"><AddReply onDone={() => { setAdding(false); reload(); }} /></Modal>
    </div>
  );
}

export default function Page() { return <Suspense fallback={<p className="muted">Загружаем…</p>}><Inbox /></Suspense>; }
