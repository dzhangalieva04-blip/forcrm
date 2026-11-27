'use client';
import { useState, type ReactNode } from 'react';
import { api, asApiError, Badge, Btn, Card, ErrorBox, Field, Leak, LinkBtn, Meter, SecretInput, toast, type ApiError } from './ui';

export type Status = 'ok' | 'todo' | 'error' | 'optional';
export function StatusBadge({ s }: { s: Status }) {
  if (s === 'ok') return <Badge tone="ok">Готово</Badge>;
  if (s === 'error') return <Badge tone="err">Ошибка</Badge>;
  if (s === 'optional') return <Badge tone="off">по желанию</Badge>;
  return <Badge tone="warn">Нужно сделать</Badge>;
}

function useAction(reload: () => void) {
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (body: unknown, okMsg: string) => {
    setError(null);
    try { const r = await api('/api/connections', { body }); toast(okMsg); reload(); return r; } catch (e) { setError(asApiError(e)); return null; }
  };
  return { error, run, setError };
}

function Shell({ id, title, status, children, demo }: { id: string; title: string; status: Status; children: ReactNode; demo?: boolean }) {
  return (
    <Card id={id} title={<span className="row">{title} <StatusBadge s={status} /></span>}>
      {demo ? <div className="warnbox" style={{ marginBottom: 10 }}>Это демо: ключи здесь не сохраняются. Войдите в рабочее пространство, чтобы подключить сервис.</div> : null}
      <div className="stack">{children}</div>
    </Card>
  );
}

export function GeminiCard({ s, reload, demo }: { s: any; reload: () => void; demo?: boolean }) {
  const [key, setKey] = useState('');
  const [models, setModels] = useState<{ id: string; displayName: string }[] | null>(null);
  const a = useAction(reload);
  const st: Status = s?.connected ? 'ok' : 'todo';
  return (
    <Shell id="gemini" title="Gemini (AI-тексты)" status={st} demo={demo}>
      <p className="muted">Бесплатный ключ Google. С ним ELYA пишет шаблоны, скрипты звонков и черновики ответов.</p>
      <ol className="hint"><li>Откройте <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a> и войдите в Google.</li><li>Нажмите «Create API key» и скопируйте ключ. Новые ключи начинаются с «AQ.» и содержат точки — это нормально.</li><li>Вставьте ниже и нажмите «Сохранить и проверить».</li></ol>
      <div className="warnbox">Не присылайте ключ в чаты и не показывайте на скриншотах. Если показали — создайте новый в Google AI Studio.</div>
      {s?.connected ? <p>Сохранён ключ <span className="mono">••••{s.last4}</span>. Модель: <b>{s.model || 'выберется автоматически'}</b></p> : null}
      {s?.usage ? <div><div className="row between"><span>Сегодня: <b>{s.usage.used} из {s.usage.limit}</b> запросов</span><small>при исчерпании AI отключится до полуночи по Алматы, тексты можно писать вручную</small></div><Meter value={s.usage.used} max={s.usage.limit} /></div> : null}
      <Field label={s?.connected ? 'Новый ключ (чтобы заменить)' : 'Ключ Gemini'}><SecretInput value={key} onChange={setKey} placeholder="AQ.… или AIza…" disabled={demo} /></Field>
      <div className="row">
        <Btn variant="primary" disabled={demo || !key.trim()} onClick={async () => { const r = await a.run({ action: 'save', service: 'gemini', values: { key } }, 'Gemini подключён'); if (r) { setKey(''); setModels(r.models); } }}>Сохранить и проверить</Btn>
        {s?.connected ? <Btn onClick={() => a.run({ action: 'test', service: 'gemini' }, 'Ключ работает')}>Проверить</Btn> : null}
        {s?.connected ? <Btn onClick={async () => { try { const r = await api('/api/connections', { body: { action: 'models' } }); setModels(r.models); } catch (e) { a.setError(asApiError(e)); } }}>Выбрать модель</Btn> : null}
      </div>
      {models ? <Field label="Модель (список получен от Google по вашему ключу)" hint="Лёгкие flash-lite быстрее и дольше остаются бесплатными."><select defaultValue={s?.model || ''} onChange={(e) => a.run({ action: 'setModel', model: e.target.value }, 'Модель сохранена')}><option value="">Автоматически (самая лёгкая flash-lite)</option>{models.map((m) => <option key={m.id} value={m.id}>{m.displayName} — {m.id}</option>)}</select></Field> : null}
      <ErrorBox error={a.error} />
      <Leak />
    </Shell>
  );
}

export function GmailCard({ s, reload, demo }: { s: any; reload: () => void; demo?: boolean }) {
  const [user, setUser] = useState(''); const [pass, setPass] = useState('');
  const a = useAction(reload);
  return (
    <Shell id="gmail" title="Gmail (письма и ответы)" status={s?.connected ? 'ok' : 'optional'} demo={demo}>
      <p className="muted">Письма уходят с вашего Gmail по одному, с паузой 60–180 секунд. Ответы подтягиваются во «Входящие» каждые 5 минут.</p>
      <ol className="hint"><li>Откройте <a href="https://myaccount.google.com/security" target="_blank" rel="noreferrer">myaccount.google.com → Безопасность</a> и включите двухэтапную аутентификацию.</li><li>Откройте <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">Пароли приложений</a>, введите название «ELYA», нажмите «Создать».</li><li>Скопируйте 16 букв (пробелы можно оставить) и вставьте ниже. Это не ваш обычный пароль.</li><li>В Gmail → Настройки → Пересылка и POP/IMAP → включите IMAP.</li></ol>
      {s?.connected ? <p>Подключён: <span className="mono">{s.user}</span>, пароль <span className="mono">••••{s.last4}</span></p> : null}
      <div className="grid g2"><Field label="Ваш Gmail"><input type="email" value={user} onChange={(e) => setUser(e.target.value)} placeholder="you@gmail.com" disabled={demo} /></Field><Field label="Пароль приложения"><SecretInput value={pass} onChange={setPass} placeholder="xxxx xxxx xxxx xxxx" disabled={demo} /></Field></div>
      <div className="row"><Btn variant="primary" disabled={demo || !user || !pass} onClick={async () => { if (await a.run({ action: 'save', service: 'gmail', values: { user, pass } }, 'Gmail подключён')) { setPass(''); } }}>Сохранить и проверить</Btn>{s?.connected ? <><Btn onClick={() => a.run({ action: 'test', service: 'gmail' }, 'Gmail отвечает')}>Проверить</Btn><Btn variant="danger" onClick={() => a.run({ action: 'delete', service: 'gmail' }, 'Gmail отключён')}>Отключить</Btn></> : null}</div>
      <ErrorBox error={a.error} />
      <Leak />
    </Shell>
  );
}

export function TelegramCard({ s, reload, demo }: { s: any; reload: () => void; demo?: boolean }) {
  const [token, setToken] = useState('');
  const a = useAction(reload);
  return (
    <Shell id="telegram" title="Telegram-бот (ответы и уведомления)" status={s?.connected ? (s.ownerLinked ? 'ok' : 'todo') : 'optional'} demo={demo}>
      <p className="muted">Бот присылает уведомления о новых ответах. Пересылайте ему ответы клиентов из Telegram — они попадут во «Входящие». Писать клиентам бот не будет.</p>
      <ol className="hint"><li>В Telegram откройте <a href="https://t.me/BotFather" target="_blank" rel="noreferrer">@BotFather</a> → /newbot → придумайте имя.</li><li>Скопируйте токен (строка вида 123456:ABC…) и вставьте ниже.</li><li>После сохранения откройте своего бота и нажмите «Start» — так ELYA узнает, куда слать уведомления.</li></ol>
      {s?.connected ? <p>Бот: <b>@{s.bot}</b> · {s.ownerLinked ? 'уведомления включены' : <b>откройте бота и нажмите Start (проверка — в течение минуты)</b>}</p> : null}
      <Field label="Токен бота"><SecretInput value={token} onChange={setToken} placeholder="123456789:AA…" disabled={demo} /></Field>
      <div className="row"><Btn variant="primary" disabled={demo || !token} onClick={async () => { if (await a.run({ action: 'save', service: 'telegram', values: { token } }, 'Бот подключён')) setToken(''); }}>Сохранить и проверить</Btn>{s?.connected ? <><Btn onClick={() => a.run({ action: 'test', service: 'telegram' }, 'Бот отвечает')}>Проверить</Btn><Btn variant="danger" onClick={() => a.run({ action: 'delete', service: 'telegram' }, 'Бот отключён')}>Отключить</Btn></> : null}</div>
      <ErrorBox error={a.error} />
      <Leak />
    </Shell>
  );
}

export function NotionCard({ s, reload, demo }: { s: any; reload: () => void; demo?: boolean }) {
  const [token, setToken] = useState(''); const [pageUrl, setPageUrl] = useState('');
  const a = useAction(reload);
  return (
    <Shell id="notion" title="Notion (двусторонняя синхронизация)" status={s?.connected ? (s.dbReady ? 'ok' : 'todo') : 'optional'} demo={demo}>
      <p className="muted">Компании и когорты выгружаются в базу Notion. Если поменять там «Этап» или «Комментарий» — изменение вернётся в ELYA в течение 5 минут.</p>
      <ol className="hint"><li>Откройте <a href="https://www.notion.so/profile/integrations" target="_blank" rel="noreferrer">notion.so/profile/integrations</a> → «New integration» → тип Internal → сохраните.</li><li>Скопируйте «Internal Integration Secret».</li><li>Создайте в Notion пустую страницу «ELYA». Нажмите ⋯ (справа сверху) → Connections → добавьте вашу интеграцию.</li><li>Скопируйте ссылку на страницу (Share → Copy link) и вставьте ниже. Нажмите «Сохранить», потом «Создать структуру».</li></ol>
      <div className="grid g2"><Field label="Секрет интеграции"><SecretInput value={token} onChange={setToken} placeholder="ntn_…" disabled={demo} /></Field><Field label="Ссылка на страницу Notion"><input value={pageUrl} onChange={(e) => setPageUrl(e.target.value)} placeholder="https://www.notion.so/…" disabled={demo} /></Field></div>
      <div className="row">
        <Btn variant="primary" disabled={demo || !token} onClick={async () => { if (await a.run({ action: 'save', service: 'notion', values: { token, pageUrl } }, 'Notion подключён')) setToken(''); }}>Сохранить и проверить</Btn>
        {s?.connected ? <Btn onClick={() => a.run({ action: 'notionSetup' }, 'База в Notion создана')}>Создать структуру</Btn> : null}
        {s?.dbReady ? <Btn onClick={() => a.run({ action: 'notionSync' }, 'Синхронизировано')}>Синхронизировать сейчас</Btn> : null}
        {s?.connected ? <Btn variant="danger" onClick={() => a.run({ action: 'delete', service: 'notion' }, 'Notion отключён')}>Отключить</Btn> : null}
      </div>
      <ErrorBox error={a.error} />
      <Leak />
    </Shell>
  );
}

export function PlacesCard({ s, reload, demo }: { s: any; reload: () => void; demo?: boolean }) {
  const [key, setKey] = useState(''); const [free, setFree] = useState(String(s?.free || 5000)); const [agree, setAgree] = useState(false);
  const a = useAction(reload);
  return (
    <Shell id="places" title="Google Maps (поиск, платно сверх лимита)" status={s?.enabled && s?.connected ? 'ok' : 'optional'} demo={demo}>
      <div className="warnbox"><b>Нужна карта в Google Cloud.</b> Бесплатно до {Number(free || 0).toLocaleString('ru-RU')} запросов в месяц (проверьте актуальный лимит Places API (New) в консоли Google). ELYA сама остановится на 80% лимита — на {Math.floor(Number(free || 0) * 0.8).toLocaleString('ru-RU')} запросах.</div>
      {s?.connected ? <div><div className="row between"><span>В этом месяце: <b>{s.used}</b> из {s.free} (стоп на {s.stopAt})</span></div><Meter value={s.used} max={s.stopAt || 1} /></div> : null}
      <ol className="hint"><li>Откройте <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">console.cloud.google.com</a>, создайте проект и привяжите платёжный аккаунт (карту).</li><li>APIs &amp; Services → Library → включите «Places API (New)».</li><li>Credentials → Create credentials → API key → ограничьте ключ только Places API (New).</li></ol>
      <div className="grid g2"><Field label="Ключ Google Maps"><SecretInput value={key} onChange={setKey} disabled={demo} /></Field><Field label="Бесплатный лимит запросов в месяц"><input type="number" value={free} onChange={(e) => setFree(e.target.value)} disabled={demo} /></Field></div>
      <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> <span>Понимаю, что сверх бесплатного лимита Google выставит счёт, и ELYA остановится на 80%.</span></label>
      <div className="row">
        <Btn variant="primary" disabled={demo || !key} onClick={async () => { if (await a.run({ action: 'save', service: 'places', values: { key } }, 'Ключ сохранён')) setKey(''); }}>Сохранить и проверить</Btn>
        {s?.connected ? (s.enabled ? <Btn variant="danger" onClick={() => a.run({ action: 'placesEnable', enabled: false }, 'Google Maps выключен')}>Выключить</Btn> : <Btn disabled={!agree} onClick={() => a.run({ action: 'placesEnable', enabled: true, free: Number(free) }, 'Google Maps включён')}>Включить</Btn>) : null}
      </div>
      <ErrorBox error={a.error} />
      <Leak />
    </Shell>
  );
}

export function CallsCard({ s, t, reload, demo }: { s: any; t: any; reload: () => void; demo?: boolean }) {
  const [key, setKey] = useState(''); const [pn, setPn] = useState(''); const [provider, setProvider] = useState(t?.provider || 'twilio');
  const a = useAction(reload);
  const ready = s?.connected && t?.connected && s?.voiceReady;
  return (
    <Shell id="calls" title="AI-звонки вашим голосом (платно)" status={ready ? 'ok' : 'optional'} demo={demo}>
      <div className="warnbox">Это <b>платно по минутам</b>: голос и диалог (ElevenLabs) + телефония (Twilio или Zadarma). По умолчанию выключено. Перед каждым запуском ELYA показывает оценку стоимости, держит месячный бюджет и сама останавливается при его достижении. Бесплатные режимы «Позвоню сама» и «Голосовое» работают без этого.</div>
      <ol className="hint">
        <li>ElevenLabs: <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noreferrer">Developers → API Keys</a> → Create → вставьте ключ ниже. Копия голоса (Instant Voice Clone) доступна на платных тарифах.</li>
        <li>Номер: купите номер в <a href="https://www.twilio.com/console" target="_blank" rel="noreferrer">Twilio</a> или подключите SIP-номер <a href="https://zadarma.com" target="_blank" rel="noreferrer">Zadarma</a>. В ElevenLabs → Agents Platform → Phone Numbers → Import (Twilio или SIP trunk).</li>
        <li>Скопируйте ID импортированного номера (Phone number ID) и вставьте ниже.</li>
        <li>Запишите свой голос в разделе <a href="/calls">«Звонки» → «AI-звонки»</a> (только ваш голос, с вашим согласием).</li>
      </ol>
      {s?.connected ? <p>ElevenLabs: ключ <span className="mono">••••{s.last4}</span> · голос: {s.voiceReady ? 'записан' : 'ещё не записан'} · номер: {t?.connected ? t.phoneNumberId : 'не указан'}</p> : null}
      <div className="grid g2">
        <Field label="Ключ ElevenLabs"><SecretInput value={key} onChange={setKey} disabled={demo} /></Field>
        <Field label="Телефония"><select value={provider} onChange={(e) => setProvider(e.target.value)} disabled={demo}><option value="twilio">Twilio</option><option value="sip">SIP (Zadarma и др.)</option></select></Field>
        <Field label="ID номера в ElevenLabs"><input value={pn} onChange={(e) => setPn(e.target.value)} placeholder="phnum_…" disabled={demo} /></Field>
      </div>
      <div className="row">
        <Btn variant="primary" disabled={demo || !key} onClick={async () => { if (await a.run({ action: 'save', service: 'elevenlabs', values: { key } }, 'ElevenLabs подключён')) setKey(''); }}>Сохранить ключ</Btn>
        <Btn disabled={demo || !pn} onClick={async () => { if (await a.run({ action: 'save', service: 'telephony', values: { phoneNumberId: pn, provider } }, 'Номер сохранён')) setPn(''); }}>Сохранить номер</Btn>
        {s?.connected ? <LinkBtn href="/calls">Записать голос и настроить бюджет →</LinkBtn> : null}
      </div>
      <ErrorBox error={a.error} />
      <Leak />
    </Shell>
  );
}
