'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api, asApiError, Badge, Btn, Card, Empty, ErrorBox, Field, Meter, Modal, toast, useLoad, type ApiError } from '@/components/ui';
import { useRecorder } from '@/components/recorder';

const OUTCOMES = [['reached', 'Дозвонилась'], ['no_answer', 'Не ответили'], ['callback', 'Перезвонить'], ['interest', 'Интерес'], ['refuse', 'Отказ']];
const READ_TEXT = `Здравствуйте! Меня зовут Эльвира, я из Алматы. Я помогаю компаниям находить новых клиентов и выстраивать понятные продажи. Сегодня солнечный день, и я спокойно читаю этот текст, чтобы мой голос звучал естественно. Один, два, три, четыре, пять. Понедельник, вторник, среда, четверг, пятница. Если вам удобно, давайте договоримся о короткой встрече на этой неделе. Спасибо, что выслушали, хорошего дня! Расскажу немного подробнее: я работаю с клиниками, детскими садами, учебными центрами и сервисными компаниями. Мы вместе разбираем, откуда приходят клиенты, что им мешает записаться и как сделать так, чтобы ни одна заявка не потерялась. Обычно на это уходит несколько дней, а результат видно уже в первую неделю.`;

function SelfCall({ item, onDone }: { item: any; onDone: () => void }) {
  const c = item.company || item;
  const [script, setScript] = useState<any>(null);
  const [outcome, setOutcome] = useState(''); const [note, setNote] = useState(''); const [cb, setCb] = useState('');
  const [err, setErr] = useState<ApiError | null>(null);
  return (
    <li className="stack">
      <div className="row between"><Link href={`/contacts/${c.id}`}><b>{c.name}</b></Link><span className="mono">{c.phone}</span></div>
      <div className="row">
        <a className="btn primary" href={`tel:${c.phone}`}>Позвонить</a>
        <Btn onClick={async () => { setErr(null); try { const r = await api('/api/calls', { body: { action: 'script', company_id: c.id, offer: item.campaign?.offer } }); setScript(r.script); } catch (e) { setErr(asApiError(e)); } }}>{script ? 'Новый скрипт' : 'Скрипт звонка (AI)'}</Btn>
      </div>
      {!script && item.body ? <div className="pre">{item.body}</div> : null}
      {script ? (
        <div className="note stack">
          <div><b>Приветствие:</b> {script.greeting}</div>
          <div><b>Про оффер:</b><ul>{(script.pitch || []).map((p: string, i: number) => <li key={i}>{p}</li>)}</ul></div>
          <div><b>Возражения:</b><ul>{(script.objections || []).map((o: any, i: number) => <li key={i}><i>«{o.q}»</i> — {o.a}</li>)}</ul></div>
          <div><b>Закрытие:</b> {script.close}</div>
        </div>
      ) : null}
      <div className="tabs">{OUTCOMES.map(([id, l]) => <button key={id} className={outcome === id ? 'on' : ''} onClick={() => setOutcome(id)}>{l}</button>)}</div>
      {outcome === 'callback' ? <Field label="Когда перезвонить"><input type="datetime-local" value={cb} onChange={(e) => setCb(e.target.value)} /></Field> : null}
      <input placeholder="Заметка (по желанию)" value={note} onChange={(e) => setNote(e.target.value)} />
      <Btn variant="primary" disabled={!outcome} onClick={async () => { setErr(null); try { await api('/api/calls', { body: { action: 'result', company_id: c.id, outcome, note, callback_at: cb ? new Date(cb).toISOString() : null, queue_id: item.company ? item.id : undefined } }); toast('Итог записан'); onDone(); } catch (e) { setErr(asApiError(e)); } }}>Сохранить итог</Btn>
      <ErrorBox error={err} />
    </li>
  );
}

function VoiceNotes() {
  const r = useRecorder(60);
  const notes = useLoad<any>('/api/voice');
  const cohorts = useLoad<any>('/api/cohorts');
  const [name, setName] = useState('Голосовое — знакомство'); const [cohort, setCohort] = useState('');
  const [err, setErr] = useState<ApiError | null>(null);
  return (
    <div className="stack">
      <Card title="Записать голосовое (до 60 секунд)">
        <p className="muted">Бесплатно. Запишите короткое голосовое под когорту. В очереди нажмите «Скачать голосовое» и прикрепите его в WhatsApp сами — автоматической отправки нет.</p>
        <div className="row">{!r.recording ? <Btn variant="primary" onClick={r.start}>● Записать</Btn> : <Btn variant="danger" onClick={r.stop}>■ Остановить ({60 - r.seconds} с)</Btn>}<span>{r.seconds} с</span></div>
        {r.recording ? <Meter value={Math.round(r.level * 100)} max={100} /> : null}
        {r.error ? <p className="warnbox">{r.error}</p> : null}
        {r.blob ? (
          <div className="stack">
            <audio controls src={URL.createObjectURL(r.blob)} />
            {r.quality() ? <p className="warnbox">{r.quality()}</p> : null}
            <div className="grid g2"><Field label="Название"><input value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="Для когорты"><select value={cohort} onChange={(e) => setCohort(e.target.value)}><option value="">Для всех</option>{(cohorts.data?.cohorts || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
            <Btn variant="primary" onClick={async () => { setErr(null); const fd = new FormData(); fd.append('file', r.blob!); fd.append('name', name); fd.append('cohort_id', cohort); fd.append('duration', String(r.seconds)); try { await api('/api/voice', { form: fd }); r.setBlob(null); toast('Сохранено'); notes.reload(); } catch (e) { setErr(asApiError(e)); } }}>Сохранить</Btn>
          </div>
        ) : null}
        <ErrorBox error={err} />
      </Card>
      <Card title="Мои голосовые">
        {!(notes.data?.notes || []).length ? <p className="muted">Пока нет записей.</p> : <ul className="list">{notes.data.notes.map((n: any) => (
          <li key={n.id} className="row between"><span><b>{n.name}</b> {n.duration_sec ? <small>· {n.duration_sec} с</small> : null}</span><span className="row">{n.url ? <audio controls src={n.url} style={{ height: 36 }} /> : null}{n.url ? <a className="btn soft small" href={n.url}>Скачать</a> : null}<Btn size="small" variant="ghost" onClick={async () => { await api('/api/voice?id=' + n.id, { method: 'DELETE' }); notes.reload(); }}>Удалить</Btn></span></li>
        ))}</ul>}
      </Card>
    </div>
  );
}

function AiCalls({ data, reload }: { data: any; reload: () => void }) {
  const ai = data?.ai || {};
  const r = useRecorder(180);
  const [samples, setSamples] = useState<Blob[]>([]);
  const [own, setOwn] = useState(false); const [consent, setConsent] = useState(false);
  const [budget, setBudget] = useState(String(ai.budget ?? 3));
  const [suffix, setSuffix] = useState(ai.introSuffix || '');
  const [record, setRecord] = useState(!!ai.record);
  const [confirm, setConfirm] = useState<any>(null); const [orgOk, setOrgOk] = useState(false);
  const [est, setEst] = useState<string>('');
  const [err, setErr] = useState<ApiError | null>(null);
  const total = samples.reduce((s, b) => s + b.size, 0);
  if (!ai.eleven) {
    return (
      <Card title={<span className="row">AI-звонок моим голосом <Badge tone="off">по желанию, платно</Badge></span>}>
        <p className="muted">Ассистент звонит в компанию вашим голосом и сразу честно представляется: «{ai.intro}». Это платно по минутам (голос + телефония), поэтому выключено.</p>
        <p>Чтобы включить: подключите ElevenLabs и номер телефонии, затем вернитесь сюда записать голос.</p>
        <Link className="btn primary" href="/connections#calls">Открыть мастер подключения</Link>
      </Card>
    );
  }
  return (
    <div className="stack">
      <Card title="1. Ваш голос (только ваш, с вашим согласием)">
        {ai.consent ? <p><Badge tone="ok">голос записан</Badge> Можно перезаписать.</p> : null}
        <p className="muted">Прочитайте текст вслух спокойно, в тихой комнате. Нужно 1–3 минуты (можно несколькими записями).</p>
        <div className="pre">{READ_TEXT}</div>
        <div className="row">{!r.recording ? <Btn variant="primary" onClick={r.start}>● Записать</Btn> : <Btn variant="danger" onClick={r.stop}>■ Остановить</Btn>}<span>{r.seconds} с</span></div>
        {r.recording ? <><small>Громкость</small><Meter value={Math.round(r.level * 100)} max={100} /></> : null}
        {r.error ? <p className="warnbox">{r.error}</p> : null}
        {r.blob ? <div className="row"><audio controls src={URL.createObjectURL(r.blob)} />{r.quality() ? <span className="warnbox">{r.quality()}</span> : <Badge tone="ok">качество нормальное</Badge>}<Btn onClick={() => { setSamples([...samples, r.blob!]); r.setBlob(null); }}>Добавить запись</Btn></div> : null}
        <p>Записей: {samples.length} · {Math.round(total / 1024)} КБ {total < 200_000 && samples.length ? <small>(маловато — запишите ещё)</small> : null}</p>
        <label className="check"><input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} /><span>Это мой голос — голос владелицы этого аккаунта.</span></label>
        <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>Это мой голос, я разрешаю создать его копию для звонков от моего имени.</span></label>
        <Btn variant="primary" disabled={!own || !consent || !samples.length} onClick={async () => { setErr(null); const fd = new FormData(); fd.append('ownVoice', 'yes'); fd.append('consent', 'yes'); samples.forEach((s) => fd.append('files', s)); try { await api('/api/voice-clone', { form: fd }); toast('Копия голоса создана'); setSamples([]); reload(); } catch (e) { setErr(asApiError(e)); } }}>Создать копию голоса</Btn>
      </Card>
      <Card title="2. Честность и бюджет">
        <Field label="Первая фраза (обязательна, не редактируется)"><div className="pre">{ai.intro}{record ? ' Разговор записывается.' : ''}</div></Field>
        <Field label="Продолжение первой фразы (можно менять)"><input value={suffix} onChange={(e) => setSuffix(e.target.value)} /></Field>
        <label className="check"><input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} /><span>Записывать разговор (ассистент скажет об этом в начале)</span></label>
        <p className="hint">На вопрос «вы робот?» ассистент всегда отвечает правду. Не называет цен и условий, которых нет в скрипте. На «не звоните» — вежливо прощается, номер уходит в стоп-лист.</p>
        <div className="grid g2"><Field label="Месячный бюджет, $" hint="При достижении звонки останавливаются автоматически."><input type="number" min={0} step={1} value={budget} onChange={(e) => setBudget(e.target.value)} /></Field>
          <div><p>Потрачено в этом месяце: <b>${ai.spent}</b> из ${ai.budget}</p><Meter value={ai.spent} max={ai.budget || 1} /><p className="hint">Звонки: будни {ai.hours?.from}:00–{ai.hours?.to}:00 по Алматы · не чаще 1 раза в 14 дней в одну компанию · сегодня {ai.todayCount} из {ai.dailyLimit}</p></div></div>
        <div className="row">
          <Btn onClick={async () => { setErr(null); try { await api('/api/profile', { method: 'PATCH', body: { aiCalls: { introSuffix: suffix, recordCalls: record, budgetUsd: Number(budget) } } }); toast('Сохранено'); reload(); } catch (e) { setErr(asApiError(e)); } }}>Сохранить</Btn>
          {ai.enabled ? <Btn variant="danger" onClick={async () => { await api('/api/connections', { body: { action: 'aiEnable', enabled: false } }); toast('AI-звонки выключены'); reload(); }}>Выключить AI-звонки</Btn>
            : <Btn variant="primary" disabled={!ai.keysReady} onClick={async () => { setErr(null); try { const e = await api('/api/calls', { body: { action: 'estimate', count: Math.max(1, (data.items || []).length) } }); if (window.confirm(`Оценка: ${e.text}. Бюджет: $${budget}/мес. Включить платные AI-звонки?`)) { await api('/api/connections', { body: { action: 'aiEnable', enabled: true, budgetUsd: Number(budget) } }); toast('AI-звонки включены'); reload(); } } catch (x) { setErr(asApiError(x)); } }}>Включить AI-звонки</Btn>}
        </div>
        {!ai.keysReady ? <p className="hint">Чтобы включить, нужны: ключ ElevenLabs, ID номера и записанный голос. <Link href="/connections#calls">Подключения</Link></p> : null}
      </Card>
      <ErrorBox error={err} />
      <Card title="3. Позвонить через AI (каждый звонок — вручную)">
        {!(data.items || []).length ? <p className="muted">В очереди нет звонков на сегодня.</p> : <ul className="list">{data.items.map((i: any) => (
          <li key={i.id} className="row between"><span><b>{i.company?.name}</b> <span className="mono">{i.company?.phone}</span></span>
            <Btn disabled={!ai.enabled} onClick={async () => { setOrgOk(false); setConfirm(i); try { const e = await api('/api/calls', { body: { action: 'estimate', count: 1 } }); setEst(e.text); } catch { setEst(''); } }}>Позвонить через AI</Btn></li>
        ))}</ul>}
        {!ai.enabled ? <p className="hint">Кнопки активны, когда AI-звонки включены.</p> : null}
      </Card>
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={`AI-звонок: ${confirm?.company?.name || ''}`}>
        <div className="stack">
          <p>Номер: <span className="mono">{confirm?.company?.phone}</span></p>
          <p>Оценка стоимости: <b>{est || '—'}</b></p>
          <p>Ассистент начнёт так: <i>«{ai.intro}{record ? ' Разговор записывается.' : ''} {suffix}»</i></p>
          <label className="check"><input type="checkbox" checked={orgOk} onChange={(e) => setOrgOk(e.target.checked)} /><span>Это номер организации из её карточки, а не личный мобильный.</span></label>
          <Btn variant="primary" disabled={!orgOk} onClick={async () => { setErr(null); try { await api('/api/calls', { body: { action: 'ai', company_id: confirm.company.id, queue_id: confirm.id, confirmedOrgNumber: true } }); toast('Звонок начат. Итог появится в карточке через пару минут'); setConfirm(null); reload(); } catch (e) { setErr(asApiError(e)); setConfirm(null); } }}>Подтверждаю — позвонить</Btn>
        </div>
      </Modal>
    </div>
  );
}

export default function Calls() {
  const [tab, setTab] = useState<'self' | 'voice' | 'ai'>('self');
  const { data, error, reload } = useLoad<any>('/api/calls');
  return (
    <div className="stack">
      <h1>Звонки</h1>
      <div className="tabs"><button className={tab === 'self' ? 'on' : ''} onClick={() => setTab('self')}>Позвоню сама · бесплатно</button><button className={tab === 'voice' ? 'on' : ''} onClick={() => setTab('voice')}>Голосовое · бесплатно</button><button className={tab === 'ai' ? 'on' : ''} onClick={() => setTab('ai')}>AI моим голосом · платно</button></div>
      <ErrorBox error={error} onRetry={reload} />
      {tab === 'self' ? (
        !data ? <p className="muted">Загружаем…</p> : !(data.items || []).length ? <Empty title="Звонков на сегодня нет" text="Добавьте канал «Звонок» в кампанию — компании появятся здесь." action={{ label: 'Создать кампанию', href: '/campaigns/new' }} /> :
          <Card title={`На сегодня: ${data.items.length}`}><ul className="list">{data.items.map((i: any) => <SelfCall key={i.id} item={i} onDone={reload} />)}</ul></Card>
      ) : null}
      {tab === 'voice' ? <VoiceNotes /> : null}
      {tab === 'ai' && data ? <AiCalls data={data} reload={reload} /> : null}
      {data?.history?.length ? <Card title="Последние звонки"><ul className="list">{data.history.map((h: any) => <li key={h.id}><div className="row between"><b>{h.company?.name}</b><small>{h.mode === 'ai' ? 'AI' : 'сама'} · {h.status === 'in_progress' ? 'идёт…' : h.outcome}</small></div>{h.summary ? <div className="hint">{h.summary}</div> : null}</li>)}</ul></Card> : null}
    </div>
  );
}
