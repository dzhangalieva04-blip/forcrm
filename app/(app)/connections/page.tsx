'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api, asApiError, Badge, Btn, Card, ErrorBox, toast, useLoad, type ApiError } from '@/components/ui';
import { CallsCard, GeminiCard, GmailCard, NotionCard, PlacesCard, TelegramCard } from '@/components/services';
import { fmtDateTime } from '@/lib/time';

function urlB64(s: string) { const p = '='.repeat((4 - (s.length % 4)) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...b].map((c) => c.charCodeAt(0))); }

export default function Connections() {
  const { data, error, reload } = useLoad<any>('/api/connections');
  const [pushErr, setPushErr] = useState<ApiError | null>(null);
  const s = data?.services || {};
  const demo = !!data?.demo;
  const enablePush = async () => {
    setPushErr(null);
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Этот браузер не поддерживает уведомления. На iPhone сначала установите ELYA на экран «Домой» (Safari → Поделиться → На экран «Домой») и откройте оттуда.');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') throw new Error('Вы не разрешили уведомления. Разрешите их в настройках браузера.');
      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = await api('/api/push');
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(publicKey) });
      await api('/api/push', { body: { subscription: sub.toJSON() } });
      toast('Уведомления включены');
    } catch (e) { const ae = asApiError(e); setPushErr(e instanceof Error && !(ae.fix && ae.what !== 'Что-то пошло не так') ? { what: 'Не получилось включить уведомления', why: e.message, fix: 'Следуйте подсказке выше.' } : ae); }
  };
  return (
    <div className="stack">
      <div className="row between"><h1>Подключения</h1><div className="row"><Link className="btn primary" href="/setup">Мастер настройки</Link><Btn onClick={reload}>Проверить всё</Btn></div></div>
      <ErrorBox error={error} onRetry={reload} />
      <Card title="Версия и фоновые задачи">
        {data?.build ? <p>Версия <b>{data.build.version}</b>{data.build.commit ? <> · сборка <span className="mono">{data.build.commit}</span></> : null}{data.build.builtAt ? <> · собрано {fmtDateTime(data.build.builtAt)}</> : null}</p> : null}
        <p className="hint">После обновления в GitHub Vercel пересобирает этот же проект — ссылка не меняется, а здесь меняется дата сборки.</p>
        {data?.worker ? <p>Cron: {data.worker.cronJob ? <Badge tone="ok">включён</Badge> : <Badge tone="warn">не включён</Badge>} · последний запуск: <b>{data.worker.lastRun ? fmtDateTime(data.worker.lastRun) : 'ещё не было'}</b> {data.worker.fresh ? <Badge tone="ok">работает</Badge> : <Badge tone="err">давно не запускался</Badge>}</p> : null}
        {data?.worker?.summary ? <details className="hint"><summary>Что сделал последний запуск</summary><pre className="pre">{Object.entries(data.worker.summary).map(([k, v]) => `${k}: ${String(v)}`).join('\n')}</pre></details> : null}
        <div className="row"><Btn onClick={enablePush}>Включить push-уведомления на этом устройстве</Btn></div>
        <ErrorBox error={pushErr} />
      </Card>
      <GeminiCard s={s.gemini} reload={reload} demo={demo} />
      <h2>По желанию</h2>
      <GmailCard s={s.gmail} reload={reload} demo={demo} />
      <TelegramCard s={s.telegram} reload={reload} demo={demo} />
      <NotionCard s={s.notion} reload={reload} demo={demo} />
      <PlacesCard s={s.places} reload={reload} demo={demo} />
      <CallsCard s={s.elevenlabs} t={s.telephony} reload={reload} demo={demo} />
    </div>
  );
}
