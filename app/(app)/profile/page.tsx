'use client';
import { useEffect, useState } from 'react';
import { api, asApiError, Btn, Card, ErrorBox, Field, toast, useLoad, type ApiError } from '@/components/ui';
import { setTheme } from '@/components/Shell';
import { CHANNELS } from '@/lib/templates';

export default function Profile() {
  const { data, error, reload } = useLoad<any>('/api/profile');
  const [p, setP] = useState<any>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  useEffect(() => { if (data?.profile) setP(data.profile); }, [data]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!p) return <p className="muted">Загружаем…</p>;
  const safe = data.safe || {};
  const lim = (k: string, v: number) => setP({ ...p, limits: { ...p.limits, [k]: v } });
  return (
    <div className="stack">
      <h1>Профиль</h1>
      <Card title="Кто пишет">
        <div className="grid g2">
          <Field label="Имя (в сообщениях)"><input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
          <Field label="Полное имя" hint="Используется в первой фразе AI-звонка."><input value={p.fullName} onChange={(e) => setP({ ...p, fullName: e.target.value })} /></Field>
          <Field label="Подпись ({{подпись}})"><input value={p.signature} onChange={(e) => setP({ ...p, signature: e.target.value })} /></Field>
          <Field label="Ваш email для тестов"><input type="email" value={p.ownEmail} onChange={(e) => setP({ ...p, ownEmail: e.target.value })} /></Field>
          <Field label="Часовой пояс"><select value={p.timezone} onChange={(e) => setP({ ...p, timezone: e.target.value })}><option value="Asia/Almaty">Алматы</option><option value="Asia/Aqtobe">Актобе / Актау / Атырау</option><option value="Europe/Moscow">Москва</option></select></Field>
          <Field label="Тема"><select value={p.theme} onChange={(e) => { setP({ ...p, theme: e.target.value }); setTheme(e.target.value as 'dark' | 'light'); }}><option value="dark">Тёмная (розовый глэм)</option><option value="light">Светлая</option></select></Field>
        </div>
      </Card>
      <Card title="Дневные лимиты">
        <p className="muted">Лимиты защищают ваши аккаунты от блокировок. Выше безопасного — на свой риск.</p>
        <div className="grid g3">{[...Object.keys(CHANNELS), 'ai_call'].map((k) => (
          <Field key={k} label={k === 'ai_call' ? 'AI-звонки' : CHANNELS[k].label} hint={p.limits[k] > (safe[k] || 999) ? `Выше безопасного (${safe[k]}) — риск блокировки` : `безопасно до ${safe[k]}`}>
            <input type="number" min={0} value={p.limits[k] ?? 0} onChange={(e) => lim(k, Number(e.target.value))} style={p.limits[k] > (safe[k] || 999) ? { borderColor: 'var(--warn)' } : undefined} />
          </Field>
        ))}</div>
        <div className="sp" />
        <Field label="Gemini: запросов в день" hint="Бесплатная квота Google ограничена. При исчерпании AI отключается до полуночи, всё остальное работает."><input type="number" min={1} value={p.geminiDailyLimit} onChange={(e) => setP({ ...p, geminiDailyLimit: Number(e.target.value) })} /></Field>
      </Card>
      <Card title="Звонки">
        <div className="grid g3">
          <Field label="С (час)"><input type="number" min={0} max={23} value={p.callHours.from} onChange={(e) => setP({ ...p, callHours: { ...p.callHours, from: Number(e.target.value) } })} /></Field>
          <Field label="До (час)"><input type="number" min={1} max={24} value={p.callHours.to} onChange={(e) => setP({ ...p, callHours: { ...p.callHours, to: Number(e.target.value) } })} /></Field>
          <Field label="Дни"><select value={p.callHours.weekdays.join(',')} onChange={(e) => setP({ ...p, callHours: { ...p.callHours, weekdays: e.target.value.split(',').map(Number) } })}><option value="1,2,3,4,5">Будни</option><option value="1,2,3,4,5,6">Пн–Сб</option></select></Field>
        </div>
      </Card>
      {warnings.length ? <div className="warnbox"><b>Внимание:</b><ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul></div> : null}
      <ErrorBox error={err} />
      <Btn variant="primary" size="big" onClick={async () => { setErr(null); try { const r = await api('/api/profile', { method: 'PATCH', body: p }); setWarnings(r.warnings || []); toast('Сохранено'); } catch (e) { setErr(asApiError(e)); } }}>Сохранить</Btn>
    </div>
  );
}
