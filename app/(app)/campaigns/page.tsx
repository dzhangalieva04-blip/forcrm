'use client';
import { api, Badge, Btn, Card, Empty, ErrorBox, LinkBtn, Meter, toast, useLoad } from '@/components/ui';
import { CHANNELS } from '@/lib/templates';

export default function Campaigns() {
  const { data, error, reload } = useLoad<any>('/api/campaigns');
  const list = (data?.campaigns || []) as any[];
  return (
    <div className="stack">
      <div className="row between"><h1>Кампании</h1><LinkBtn href="/campaigns/new" variant="primary">Новая кампания</LinkBtn></div>
      <ErrorBox error={error} onRetry={reload} />
      {data && !list.length ? <Empty title="Кампаний пока нет" text="Кампания = когорта + оффер + каналы. ELYA сама разложит отправку по дням с безопасными лимитами." action={{ label: 'Создать первую', href: '/campaigns/new' }} /> : null}
      {list.map((k) => (
        <Card key={k.id} title={<span className="row">{k.name} <Badge tone={k.status === 'active' ? 'ok' : 'off'}>{k.status === 'active' ? 'идёт' : k.status === 'paused' ? 'на паузе' : k.status}</Badge></span>}
          right={k.status === 'active' ? <Btn size="small" onClick={async () => { await api('/api/campaigns', { body: { action: 'pause', id: k.id } }); toast('Пауза'); reload(); }}>Пауза</Btn> : k.status === 'paused' ? <Btn size="small" onClick={async () => { await api('/api/campaigns', { body: { action: 'resume', id: k.id } }); toast('Продолжаем'); reload(); }}>Продолжить</Btn> : null}>
          <p className="muted">{(k.channels || []).map((c: string) => CHANNELS[c]?.label || c).join(' → ')}</p>
          <div className="row between"><span>Отправлено {k.sent} из {k.total}</span></div>
          <Meter value={k.sent} max={k.total || 1} />
        </Card>
      ))}
    </div>
  );
}
