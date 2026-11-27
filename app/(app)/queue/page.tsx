'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api, asApiError, Badge, Btn, Card, copyText, Empty, ErrorBox, toast, useLoad, type ApiError } from '@/components/ui';
import { CHANNELS, channelLink } from '@/lib/templates';

const ORDER = ['email', 'whatsapp', 'telegram', 'instagram', 'linkedin', 'tiktok', 'call'];

export default function Queue() {
  const { data, error, loading, reload } = useLoad<any>('/api/queue');
  const [err, setErr] = useState<ApiError | null>(null);
  const voice = useLoad<any>('/api/voice');
  const notes = (voice.data?.notes || []) as any[];
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <p className="muted">Загружаем…</p>;
  const items = (data?.items || []) as any[];
  if (!items.length) return <div className="stack"><h1>Очередь</h1><Empty title="На сегодня всё отправлено" text="Новые сообщения появятся, когда вы запустите кампанию." action={{ label: 'Создать рассылку', href: '/campaigns/new' }} /></div>;
  const mark = async (id: string, action: string) => { setErr(null); try { await api('/api/queue', { body: { id, action } }); toast(action === 'sent' ? 'Отмечено как отправленное' : 'Готово'); reload(); } catch (e) { setErr(asApiError(e)); } };
  return (
    <div className="stack">
      <h1>Очередь на сегодня</h1>
      <p className="muted">Мессенджеры: нажмите «Открыть чат» — откроется переписка с готовым текстом (он же скопируется). Отправку нажимаете вы сами, затем «Отправлено». ELYA не управляет вашими личными аккаунтами.</p>
      <ErrorBox error={err} />
      {ORDER.filter((ch) => items.some((i) => i.channel === ch)).map((ch) => {
        const list = items.filter((i) => i.channel === ch);
        const sent = data?.sentToday?.[ch] || 0, limit = data?.limits?.[ch] || 0;
        return (
          <Card key={ch} title={<span className="row">{CHANNELS[ch]?.label} <Badge tone={sent >= limit ? 'err' : 'info'}>отправлено {sent} из {limit}</Badge></span>}>
            {ch === 'email' ? <div className="note" style={{ marginBottom: 10 }}>Письма уходят автоматически через ваш Gmail — по одному, с паузой 60–180 секунд, только из запущенных кампаний. Здесь можно пропустить ненужные.</div> : null}
            {ch === 'call' ? <div className="note" style={{ marginBottom: 10 }}>Звонки — в разделе <Link href="/calls">«Звонки»</Link>: там скрипт, кнопка «Позвонить» и форма итога.</div> : null}
            <ul className="list">{list.map((i) => {
              const link = channelLink(ch, i.company || {}, i.body);
              return (
                <li key={i.id} className="stack">
                  <div className="row between"><Link href={`/contacts/${i.company?.id}`}><b>{i.company?.name}</b></Link><small>{i.step ? `follow-up ${i.step === 1 ? '3 дня' : '7 дней'}` : 'первое'} · {i.campaign?.name || ''}</small></div>
                  {i.subject ? <div><small>Тема:</small> {i.subject}</div> : null}
                  {i.body ? <div className="pre">{i.body}</div> : null}
                  <div className="row">
                    {ch !== 'email' && ch !== 'call' && link ? <a className="btn primary" href={link} target="_blank" rel="noreferrer" onClick={() => copyText(i.body)}>Открыть чат</a> : null}
                    {ch !== 'email' && ch !== 'call' ? <Btn disabled={sent >= limit} onClick={() => mark(i.id, 'sent')}>Отправлено</Btn> : null}
                    {ch === 'call' ? <Link className="btn primary" href="/calls">К звонку</Link> : null}
                    {ch === 'whatsapp' && notes.length ? (() => { const n = notes.find((x) => x.cohort_id && x.cohort_id === i.company?.cohort_id) || notes.find((x) => !x.cohort_id) || notes[0]; return n?.url ? <a className="btn soft" href={n.url} download>Скачать голосовое</a> : null; })() : null}
                    <Btn variant="ghost" onClick={() => copyText(i.body)}>Скопировать текст</Btn>
                    <Btn variant="ghost" onClick={() => mark(i.id, 'later')}>Завтра</Btn>
                    <Btn variant="ghost" onClick={() => mark(i.id, 'skip')}>Пропустить</Btn>
                  </div>
                  {ch === 'telegram' || ch === 'instagram' || ch === 'linkedin' || ch === 'tiktok' ? <small className="muted">Если текст не подставился сам — он уже скопирован, вставьте его в чат.</small> : null}
                </li>
              );
            })}</ul>
          </Card>
        );
      })}
    </div>
  );
}
