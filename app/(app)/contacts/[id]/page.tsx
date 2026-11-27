'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, asApiError, Badge, Btn, Card, ErrorBox, Field, toast, useLoad, type ApiError } from '@/components/ui';
import { STAGES } from '@/lib/stages';
import { CHANNELS, channelLink } from '@/lib/templates';
import { fmtDateTime } from '@/lib/time';

const FIELDS: [string, string][] = [['name', 'Название'], ['contact_name', 'Контактное лицо'], ['city', 'Город'], ['district', 'Район'], ['address', 'Адрес'], ['phone', 'Телефон организации'], ['whatsapp', 'WhatsApp'], ['email', 'Email'], ['website', 'Сайт'], ['telegram', 'Telegram'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['tiktok', 'TikTok']];

export default function Company() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, reload } = useLoad<any>(`/api/companies/${id}`);
  const [form, setForm] = useState<Record<string, string>>({});
  const [err, setErr] = useState<ApiError | null>(null);
  const [reply, setReply] = useState(''); const [ch, setCh] = useState('whatsapp');
  useEffect(() => { if (data?.company) setForm(Object.fromEntries([...FIELDS.map(([k]) => [k, data.company[k] || '']), ['comment', data.company.comment || '']])); }, [data]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <p className="muted">Загружаем…</p>;
  const c = data.company;
  const act = async (b: unknown, msg: string) => { setErr(null); try { await api('/api/companies', { body: b }); toast(msg); reload(); } catch (e) { setErr(asApiError(e)); } };
  const timeline = [...data.messages.map((m: any) => ({ ...m, kind: 'msg' })), ...data.calls.map((x: any) => ({ ...x, kind: 'call' }))].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  return (
    <div className="stack">
      <div className="row between"><h1>{c.name}</h1><div className="row">{c.do_not_contact ? <Badge tone="err">в стоп-листе</Badge> : null}{c.cohort ? <Badge>{c.cohort.name}</Badge> : null}</div></div>
      <ErrorBox error={err} />
      <div className="grid g2">
        <Card title="Этап и действия">
          <div className="stack">
            <select value={c.stage} onChange={(e) => act({ action: 'stage', id, stage: e.target.value }, 'Этап обновлён')}>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
            <div className="row">
              {['whatsapp', 'telegram', 'instagram', 'linkedin', 'call', 'email'].map((k) => { const l = channelLink(k, c); return l ? <a key={k} className="btn soft small" href={l} target="_blank" rel="noreferrer">{CHANNELS[k].label}</a> : null; })}
            </div>
            {!c.do_not_contact ? <Btn variant="danger" onClick={() => confirm('Больше не писать и не звонить этой компании ни по одному каналу?') && act({ action: 'stop', id }, 'Добавлено в стоп-лист')}>Не писать больше</Btn> : null}
            <Btn variant="ghost" onClick={async () => { if (confirm('Удалить компанию навсегда?')) { await act({ action: 'delete', id }, 'Удалено'); router.push('/contacts'); } }}>Удалить</Btn>
          </div>
        </Card>
        <Card title="Добавить ответ">
          <div className="stack">
            <select value={ch} onChange={(e) => setCh(e.target.value)}>{Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
            <textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Вставьте ответ клиента" />
            <Btn variant="primary" disabled={!reply.trim()} onClick={async () => { try { await api('/api/inbox', { body: { action: 'add', company_id: id, channel: ch, text: reply } }); setReply(''); toast('Ответ добавлен во «Входящие»'); reload(); } catch (e) { setErr(asApiError(e)); } }}>Добавить</Btn>
          </div>
        </Card>
      </div>
      <Card title="Карточка" right={<Btn variant="primary" size="small" onClick={() => act({ action: 'update', id, patch: form }, 'Сохранено')}>Сохранить</Btn>}>
        <div className="grid g3">{FIELDS.map(([k, l]) => <Field key={k} label={l} hint={c.sources?.[k] ? 'Источник: ' + c.sources[k] : undefined}><input value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>)}</div>
        <div className="sp" /><Field label="Комментарий"><textarea value={form.comment || ''} onChange={(e) => setForm({ ...form, comment: e.target.value })} /></Field>
      </Card>
      {data.tasks.filter((t: any) => !t.done).length ? <Card title="Задачи"><ul className="list">{data.tasks.filter((t: any) => !t.done).map((t: any) => <li key={t.id}>{t.title} · {fmtDateTime(t.due_at)}</li>)}</ul></Card> : null}
      <Card title="История">
        {!timeline.length ? <p className="muted">Пока ничего не было.</p> : <ul className="list">{timeline.map((t: any) => (
          <li key={t.kind + t.id}><div className="row between"><b>{t.kind === 'msg' ? `${t.direction === 'in' ? '← Ответ' : '→ Отправлено'} · ${CHANNELS[t.channel]?.label || t.channel}` : `☎ Звонок (${t.mode === 'ai' ? 'AI' : 'сама'}) · ${t.outcome || t.status}`}</b><small>{fmtDateTime(t.created_at)}</small></div>
            {t.kind === 'msg' ? <div className="pre">{t.subject ? 'Тема: ' + t.subject + '\n' : ''}{t.body}</div> : <div className="hint">{t.summary || t.note || ''}</div>}</li>
        ))}</ul>}
      </Card>
      <Link href="/contacts">← Ко всем контактам</Link>
    </div>
  );
}
