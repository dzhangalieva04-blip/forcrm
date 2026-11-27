'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Generator from '@/components/Generator';
import { api, asApiError, Badge, Btn, copyText, ErrorBox, SecretInput, Toasts, toast, useLoad, type ApiError } from '@/components/ui';
import { CallsCard, GeminiCard, GmailCard, NotionCard, PlacesCard, StatusBadge, TelegramCard, type Status } from '@/components/services';
import { fmtDateTime } from '@/lib/time';

function Step({ n, title, status, children, id }: { n: number; title: string; status: Status; children: React.ReactNode; id?: string }) {
  return (
    <section className="card" id={id}>
      <div className="wizstep">
        <div className={`num ${status === 'ok' ? 'ok' : ''}`}>{status === 'ok' ? '✓' : n}</div>
        <div className="stack"><div className="row between"><h2 style={{ margin: 0 }}>{title}</h2><StatusBadge s={status} /></div>{children}</div>
      </div>
    </section>
  );
}

function AccountForm({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [code, setCode] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  return (
    <div className="stack">
      <div className="grid g2">
        <div><label className="f">Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="f">Пароль (от 8 символов)</label><SecretInput value={pw} onChange={setPw} /></div>
      </div>
      <div><label className="f">Код настройки</label><SecretInput value={code} onChange={setCode} placeholder="значение CRON_SECRET из Vercel" /><div className="hint">Это защита: создать аккаунт может только тот, у кого есть доступ к Vercel. Вставьте значение CRON_SECRET (только значение).</div></div>
      <Btn variant="primary" onClick={async () => { setError(null); try { await api('/api/auth/setup-account', { body: { email, password: pw, setupCode: code } }); toast('Аккаунт создан — теперь войдите'); onDone(); } catch (e) { setError(asApiError(e)); } }}>Создать аккаунт</Btn>
      <ErrorBox error={error} />
    </div>
  );
}

export default function Setup() {
  const health = useLoad<any>('/api/health');
  const conn = useLoad<any>('/api/connections');
  const [cronErr, setCronErr] = useState<ApiError | null>(null);
  useEffect(() => { const t = setInterval(() => { health.reload(); }, 30000); return () => clearInterval(t); }, [health.reload]);
  const h = health.data;
  const env = (h?.env || []) as any[];
  const envOk = env.length > 0 && env.filter((e) => e.required).every((e) => e.ok);
  const dbOk = !!h?.db?.ok;
  const accOk = !!h?.db?.account;
  const loggedIn = !!conn.data && !conn.data.demo;
  const cronOk = !!h?.db?.cron_job && !!h?.db?.cronFresh;
  const svc = conn.data?.services || {};
  const lastHttp = h?.db?.last_http;
  return (
    <div className="main" style={{ margin: '0 auto' }}>
      <div className="row between"><div className="logo">ELYA<small>мастер настройки</small></div><div className="row"><Link className="btn ghost small" href={loggedIn ? '/' : '/login'}>{loggedIn ? 'В приложение' : 'Ко входу'}</Link><Btn size="small" onClick={() => { health.reload(); conn.reload(); }}>Проверить всё</Btn></div></div>
      <p className="muted">Идите по шагам сверху вниз. У каждого шага — что сделать, где найти и кнопка «Проверить». Серые «по желанию» можно пропустить: приложение работает и без них.</p>
      {h?.build ? <p className="hint">Версия {h.build.version}{h.build.commit ? ` · сборка ${h.build.commit}` : ''}{h.build.builtAt ? ` · от ${fmtDateTime(h.build.builtAt)}` : ''}</p> : null}
      <ErrorBox error={health.error} onRetry={health.reload} />

      <Step n={1} title="Supabase и переменные окружения" status={envOk ? 'ok' : env.some((e) => e.found && !e.ok) ? 'error' : 'todo'}>
        <ol>
          <li>Зайдите на <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">supabase.com</a> → New project (бесплатный план, регион Frankfurt). Придумайте пароль базы и сохраните его.</li>
          <li>Откройте Project Settings → <b>Data API</b>: скопируйте <b>Project URL</b> → это <span className="mono">NEXT_PUBLIC_SUPABASE_URL</span>.</li>
          <li>Project Settings → <b>API Keys</b>: ключ <b>publishable</b> (или старый <b>anon</b>) → <span className="mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</span> (или <span className="mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</span>). Ключ <b>secret</b> (или старый <b>service_role</b>) → <span className="mono">SUPABASE_SECRET_KEY</span> (или <span className="mono">SUPABASE_SERVICE_ROLE_KEY</span>). Подходит любой из вариантов.</li>
          <li>Сгенерируйте два секрета кнопкой ниже и добавьте их в Vercel по одному.</li>
          <li>Vercel → ваш проект → Settings → Environment Variables → для каждой: Key = имя, Value = значение → Save. Ещё добавьте <span className="mono">ALLOW_SIGNUP</span> = <span className="mono">false</span>.</li>
          <li>Vercel → Deployments → ⋯ у последнего → <b>Redeploy</b>. Без этого новые переменные не подхватятся. Затем нажмите «Проверить».</li>
        </ol>
        <Generator />
        <div className="scroll"><table><thead><tr><th>Что</th><th>Переменная</th><th>Статус</th><th>Пояснение</th></tr></thead><tbody>
          {env.map((e) => <tr key={e.id}><td>{e.label}</td><td className="mono">{e.found || e.names.join(' или ')}</td><td>{e.ok ? <Badge tone="ok">найдена</Badge> : e.found ? <Badge tone="err">ошибка</Badge> : e.required ? <Badge tone="warn">нет</Badge> : <Badge tone="off">по желанию</Badge>}</td><td className="hint">{e.reason}</td></tr>)}
        </tbody></table></div>
        <Btn onClick={health.reload}>Проверить</Btn>
      </Step>

      <Step n={2} title="База: выполнить setup.sql" status={!envOk ? 'todo' : dbOk ? 'ok' : h?.db?.reason ? 'error' : 'todo'}>
        <ol>
          <li>Нажмите «Скопировать setup.sql».</li>
          <li>Supabase → ваш проект → <b>SQL Editor</b> → New query → вставьте (Ctrl/⌘+V) → <b>Run</b>. Должно появиться «ELYA: база готова ✔».</li>
          <li>Файл безопасно запускать повторно — например, после обновлений ELYA.</li>
        </ol>
        <div className="row"><Btn variant="primary" onClick={async () => { const r = await fetch('/api/setup-sql'); await copyText(await r.text()); }}>Скопировать setup.sql</Btn><a className="btn ghost" href="https://supabase.com/dashboard/project/_/sql/new" target="_blank" rel="noreferrer">Открыть SQL Editor</a><Btn onClick={health.reload}>Проверить</Btn></div>
        {h?.db && !h.db.ok ? <div className="err"><h3>{h.db.reason || 'База не настроена'}</h3>{h.db.fix ? <p>{h.db.fix}</p> : null}{h.db.details ? <p className="hint mono">{h.db.details}</p> : null}</div> : null}
      </Step>

      <Step n={3} id="account" title="Аккаунт владельца" status={accOk ? 'ok' : 'todo'}>
        {accOk ? <p>Аккаунт уже создан. {loggedIn ? 'Вы вошли.' : <Link href="/login">Войдите</Link>}</p> : dbOk ? <AccountForm onDone={() => health.reload()} /> : <p className="muted">Сначала выполните шаг 2.</p>}
      </Step>

      <Step n={4} title="Фоновые задачи (Cron раз в минуту)" status={cronOk ? 'ok' : h?.db?.cron_job ? 'error' : 'todo'}>
        <p className="muted">Vercel Hobby разрешает Cron только раз в сутки, поэтому раз в минуту ELYA будит Supabase (pg_cron). Адрес и секрет хранятся в Supabase Vault.</p>
        {!loggedIn ? <p>Войдите, чтобы включить. <Link href="/login">Вход</Link></p> : (
          <div className="row"><Btn variant="primary" onClick={async () => { setCronErr(null); try { await api('/api/cron/setup', { method: 'POST' }); toast('Cron включён. Первый запуск — в течение минуты'); setTimeout(health.reload, 65000); } catch (e) { setCronErr(asApiError(e)); } }}>{h?.db?.cron_job ? 'Перенастроить Cron' : 'Включить фоновые задачи'}</Btn><Btn onClick={health.reload}>Проверить</Btn></div>
        )}
        <p>Последний запуск: <b>{h?.db?.last_worker_run ? fmtDateTime(h.db.last_worker_run) : 'ещё не было'}</b> {h?.db?.last_worker_run ? (h.db.cronFresh ? <Badge tone="ok">меньше 3 минут назад</Badge> : <Badge tone="err">больше 3 минут назад</Badge>) : null}</p>
        {lastHttp?.status === 401 ? <div className="err"><h3>Supabase стучится, но секрет не совпадает (401)</h3><p>Скорее всего, CRON_SECRET в Vercel поменяли. Сделайте Redeploy и нажмите «Перенастроить Cron».</p></div> : null}
        {lastHttp && lastHttp.status && lastHttp.status >= 500 ? <div className="err"><h3>Воркер ответил ошибкой {lastHttp.status}</h3><p>Откройте «Подключения» — там видно, какой шаг упал.</p></div> : null}
        {lastHttp?.error ? <div className="err"><h3>Supabase не достучался до приложения</h3><p className="mono">{lastHttp.error}</p><p>Проверьте, что сайт открывается по ссылке Vercel, и нажмите «Перенастроить Cron» с этой ссылки.</p></div> : null}
        <ErrorBox error={cronErr} />
      </Step>

      {loggedIn ? (
        <>
          <GeminiCard s={svc.gemini} reload={conn.reload} />
          <h2 style={{ marginTop: 24 }}>По желанию</h2>
          <GmailCard s={svc.gmail} reload={conn.reload} />
          <TelegramCard s={svc.telegram} reload={conn.reload} />
          <NotionCard s={svc.notion} reload={conn.reload} />
          <PlacesCard s={svc.places} reload={conn.reload} />
          <CallsCard s={svc.elevenlabs} t={svc.telephony} reload={conn.reload} />
        </>
      ) : (
        <section className="card"><h2>Шаги 5–10: Gemini, Gmail, Telegram, Notion, Google Maps, звонки</h2><p className="muted">Появятся здесь после входа.</p><Link className="btn primary" href="/login">Войти</Link></section>
      )}
      <Toasts />
    </div>
  );
}
