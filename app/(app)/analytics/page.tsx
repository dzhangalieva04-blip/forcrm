'use client';
import { Card, Empty, ErrorBox, useLoad } from '@/components/ui';

function Table({ rows }: { rows: { key: string; sent: number; replied: number }[] }) {
  return <div className="scroll"><table><thead><tr><th></th><th>Отправлено</th><th>Ответили</th><th>Конверсия</th></tr></thead><tbody>{rows.map((r) => <tr key={r.key}><td>{r.key}</td><td>{r.sent}</td><td>{r.replied}</td><td><b>{r.sent ? Math.round((r.replied / r.sent) * 100) : 0}%</b></td></tr>)}</tbody></table></div>;
}

export default function Analytics() {
  const { data, error, reload } = useLoad<any>('/api/analytics');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <p className="muted">Считаем…</p>;
  if (!data.byChannel.length) return <div className="stack"><h1>Аналитика</h1><Empty title="Пока нечего считать" text="Статистика появится после первых отправленных сообщений." action={{ label: 'Создать рассылку', href: '/campaigns/new' }} /></div>;
  return (
    <div className="stack">
      <h1>Аналитика</h1>
      {data.best ? <Card className="glam" title="Лучший шаблон"><p style={{ fontSize: '1.1rem' }}><b>{data.best.key}</b> — {data.best.replied} ответов из {data.best.sent} ({Math.round((data.best.replied / data.best.sent) * 100)}%)</p></Card> : null}
      <Card title="По каналам"><Table rows={data.byChannel} /></Card>
      <Card title="По когортам"><Table rows={data.byCohort} /></Card>
      <Card title="По шаблонам"><Table rows={data.byTemplate} /></Card>
      {data.callStats ? <Card title="Звонки"><p>Всего {data.callStats.total} · интерес/встреча {data.callStats.interest}</p></Card> : null}
    </div>
  );
}
