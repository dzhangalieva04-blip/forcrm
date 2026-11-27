'use client';
import { useState } from 'react';
import { copyText } from './ui';

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
export const genEncryptionKey = () => b64(crypto.getRandomValues(new Uint8Array(32)));
export const genCronSecret = () => b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// Показываем значения по одному, чтобы их было трудно перепутать.
export default function Generator() {
  const [vals, setVals] = useState<{ ENCRYPTION_KEY: string; CRON_SECRET: string } | null>(null);
  const [cur, setCur] = useState<'ENCRYPTION_KEY' | 'CRON_SECRET'>('ENCRYPTION_KEY');
  if (!vals) return <button className="btn primary" onClick={() => setVals({ ENCRYPTION_KEY: genEncryptionKey(), CRON_SECRET: genCronSecret() })}>Сгенерировать ENCRYPTION_KEY и CRON_SECRET</button>;
  return (
    <div className="note stack">
      <div className="tabs">
        <button className={cur === 'ENCRYPTION_KEY' ? 'on' : ''} onClick={() => setCur('ENCRYPTION_KEY')}>1. ENCRYPTION_KEY</button>
        <button className={cur === 'CRON_SECRET' ? 'on' : ''} onClick={() => setCur('CRON_SECRET')}>2. CRON_SECRET</button>
      </div>
      <div className="grid g2">
        <div><label className="f">Поле Key (имя)</label><div className="row"><code className="pre mono" style={{ flex: 1 }}>{cur}</code><button className="btn soft small" onClick={() => copyText(cur)}>Скопировать имя</button></div></div>
        <div><label className="f">Поле Value (значение)</label><div className="row"><code className="pre mono" style={{ flex: 1 }}>{vals[cur]}</code><button className="btn primary small" onClick={() => copyText(vals[cur])}>Скопировать значение</button></div></div>
      </div>
      <ul className="hint">
        <li>В Vercel в поле <b>Key</b> вставьте имя, в поле <b>Value</b> — только значение, без «{cur}=».</li>
        <li>Переключатель <b>Sensitive</b> оставьте выключенным: иначе значение нельзя будет посмотреть и сверить при проверке.</li>
        <li>Environments: отметьте все (Production, Preview, Development).</li>
        <li>Сохраните оба значения сразу: после обновления этой страницы сгенерируются новые. ENCRYPTION_KEY потом не меняйте — иначе сохранённые ключи придётся вводить заново.</li>
      </ul>
    </div>
  );
}
