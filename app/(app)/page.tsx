'use client';
import Link from 'next/link';
import { api, Btn, Card, Empty, ErrorBox, LinkBtn, Meter, toast, useLoad } from '@/components/ui';
import { fmtDateTime } from '@/lib/time';

export default function Today() {
  const { data, error, loading, reload } = useLoad<any>('/api/today');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <p className="muted">Загружаем…</p>;
  const d = data || {};
  const next = d.toSend > 0 ? { label: `Отправить ${d.toSend} сообщений из очереди`, href: '/queue' }
    : d.replied > 0 ? { label: `Разобрать ответы: ${d.replied}`, href: '/inbox' }
    : d.callsToday > 0 ? { label: `Сделать звонки: ${d.callsToday}`, href: '/calls' }
    : d.followups > 0 ? { label: `Отправить follow-up: ${d.followups}`, href: '/queue' }
    : { label: 'Создать рассылку', href: '/campaigns/new' };
  return (
    <div className="stack">
      <h1>Сегодня</h1>
      {!d.hasCompanies ? (
        <Empty title="Импортируйте компании или найдите новые" text="ELYA начинает работать, когда в базе есть компании. Самый быстрый путь — импорт вашей таблицы." action={{ label: 'Импортировать таблицу', href: '/import' }} />
      ) : (
        <>
          <div className="grid g4">
            <Link href="/queue" className="card glam stat"><div className="v">{d.toSend}</div><div className="l">Нужно отправить</div></Link>
            <Link href="/inbox" className="card glam stat"><div className="v">{d.replied}</div><div className="l">Ответили</div></Link>
            <Link href="/calls" className="card glam stat"><div className="v">{d.callsToday}</div><div className="l">Звонки на сегодня</div></Link>
            <Link href="/queue" className="card glam stat"><div className="v">{d.followups}</div><div className="l">Follow-up</div></Link>
          </div>
          <LinkBtn href={next.href} variant="primary" size="big">{next.label} →</LinkBtn>
        </>
      )}
      {d.tasks?.length ? (
        <Card title="Задачи на сегодня">
          <ul className="list">{d.tasks.map((t: any) => (
            <li key={t.id} className="row between"><span>{t.company_id ? <Link href={`/contacts/${t.company_id}`}>{t.title}</Link> : t.title} <small>· {fmtDateTime(t.due_at)}</small></span>
              <Btn size="small" onClick={async () => { await api('/api/tasks', { body: { action: 'done', id: t.id } }); toast('Готово'); reload(); }}>Сделано</Btn></li>
          ))}</ul>
        </Card>
      ) : null}
      {d.gemini ? <Card title="AI сегодня"><div className="row between"><span>{d.gemini.used} из {d.gemini.limit} запросов</span><Link href="/connections#gemini">настроить</Link></div><Meter value={d.gemini.used} max={d.gemini.limit} /></Card> : null}
    </div>
  );
}
