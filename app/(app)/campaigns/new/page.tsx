'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api, asApiError, Btn, Card, ErrorBox, Field, toast, useLoad, type ApiError } from '@/components/ui';
import { STAGES } from '@/lib/stages';
import { CHANNELS, render, VARIABLES } from '@/lib/templates';

type Tpl = { subject?: string; body: string; followup3?: string; followup7?: string };
const ALL = ['email', 'whatsapp', 'telegram', 'instagram', 'linkedin', 'tiktok', 'call'];
const TONES = [['friendly', 'Дружелюбно'], ['formal', 'Официально'], ['short', 'Коротко']];

function Wizard() {
  const sp = useSearchParams();
  const [step, setStep] = useState(1);
  const cohorts = useLoad<any>('/api/cohorts');
  const profile = useLoad<any>('/api/profile');
  const [cohortId, setCohortId] = useState(sp.get('cohort') || '');
  const [filters, setFilters] = useState<{ hasWhatsapp?: boolean; hasEmail?: boolean; district?: string; stage?: string }>({ stage: 'new' });
  const [match, setMatch] = useState<{ count: number; sample: any[] } | null>(null);
  const [offer, setOffer] = useState(''); const [tone, setTone] = useState('friendly');
  const [channels, setChannels] = useState<string[]>(['email', 'whatsapp', 'call']);
  const [followups, setFollowups] = useState({ d3: true, d7: false });
  const [templates, setTemplates] = useState<Record<string, Tpl>>({});
  const [plan, setPlan] = useState<{ text: string; skipped: number } | null>(null);
  const [name, setName] = useState('');
  const [err, setErr] = useState<ApiError | null>(null);
  const [launched, setLaunched] = useState<string | null>(null);

  useEffect(() => { if (!cohortId && cohorts.data?.cohorts?.[0]) setCohortId(cohorts.data.cohorts[0].id); }, [cohorts.data, cohortId]);
  useEffect(() => {
    if (!cohortId) return;
    const t = setTimeout(() => api('/api/campaigns', { body: { action: 'count', cohort_id: cohortId, filters } }).then(setMatch).catch((e) => setErr(asApiError(e))), 300);
    return () => clearTimeout(t);
  }, [cohortId, filters]);
  useEffect(() => { if (step === 4) api('/api/campaigns', { body: { action: 'plan', cohort_id: cohortId, filters, channels, followups } }).then(setPlan).catch((e) => setErr(asApiError(e))); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = cohorts.data?.cohorts?.find((x: any) => x.id === cohortId); if (c && !name) setName(c.name); }, [cohortId, cohorts.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const signature = profile.data?.profile?.signature || '';
  const move = (i: number, d: number) => { const c = [...channels]; const j = i + d; if (j < 0 || j >= c.length) return; [c[i], c[j]] = [c[j], c[i]]; setChannels(c); };
  const toggle = (ch: string) => setChannels(channels.includes(ch) ? channels.filter((c) => c !== ch) : [...channels, ch]);
  const generate = async () => { setErr(null); try { const r = await api('/api/campaigns', { body: { action: 'generate', offer, tone, channels, followups, sample: match?.sample?.[0] } }); setTemplates(r.templates); toast('Тексты готовы — можно править'); } catch (e) { setErr(asApiError(e)); } };
  const manual = () => setTemplates(Object.fromEntries(channels.map((c) => [c, templates[c] || { subject: c === 'email' ? 'Предложение для {{название}}' : undefined, body: 'Здравствуйте, {{имя}}! Меня зовут ' + (profile.data?.profile?.name || 'Эльвира') + '. {{оффер}}\n\n{{подпись}}', followup3: 'Здравствуйте! Напомню о своём сообщении — актуально?', followup7: 'Последний раз беспокою: если интересно, напишите, пожалуйста.' }])));
  const setT = (ch: string, k: keyof Tpl, v: string) => setTemplates({ ...templates, [ch]: { ...(templates[ch] || { body: '' }), [k]: v } });
  const canNext = step === 1 ? !!cohortId && (match?.count || 0) > 0 : step === 2 ? offer.trim().length > 10 : step === 3 ? channels.length > 0 && channels.every((c) => templates[c]?.body?.trim()) : true;

  if (launched) return (
    <Card className="glam" title="Кампания запущена">
      <p style={{ fontSize: '1.15rem' }}>{launched}</p>
      <p className="muted">Письма уйдут сами по расписанию. Сообщения в мессенджеры и звонки ждут вас в очереди.</p>
      <div className="row"><Link className="btn primary big" href="/queue">Открыть очередь →</Link><Link className="btn soft" href="/campaigns">Все кампании</Link></div>
    </Card>
  );

  return (
    <div className="stack">
      <h1>Новая кампания · шаг {step} из 4</h1>
      <div className="steps" aria-hidden>{[1, 2, 3, 4].map((i) => <div key={i} className={i <= step ? 'on' : ''} />)}</div>
      <ErrorBox error={err} />
      {step === 1 ? (
        <Card title="Кто: когорта и фильтр">
          <div className="grid g2">
            <Field label="Когорта"><select value={cohortId} onChange={(e) => setCohortId(e.target.value)}>{!(cohorts.data?.cohorts || []).length ? <option value="">Нет когорт — сначала импорт</option> : null}{(cohorts.data?.cohorts || []).map((c: any) => <option key={c.id} value={c.id}>{c.name} ({c.count})</option>)}</select></Field>
            <Field label="Этап"><select value={filters.stage || ''} onChange={(e) => setFilters({ ...filters, stage: e.target.value || undefined })}><option value="">Любой</option>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
            <Field label="Район (необязательно)"><input value={filters.district || ''} onChange={(e) => setFilters({ ...filters, district: e.target.value || undefined })} /></Field>
            <div className="stack"><label className="check"><input type="checkbox" checked={!!filters.hasWhatsapp} onChange={(e) => setFilters({ ...filters, hasWhatsapp: e.target.checked })} />есть WhatsApp</label><label className="check"><input type="checkbox" checked={!!filters.hasEmail} onChange={(e) => setFilters({ ...filters, hasEmail: e.target.checked })} />есть email</label></div>
          </div>
          <p style={{ fontSize: '1.2rem', marginTop: 12 }}>Подходит <b>{match?.count ?? '…'}</b> компаний</p>
          {!(cohorts.data?.cohorts || []).length ? <Link className="btn primary" href="/import">Импортировать компании</Link> : null}
        </Card>
      ) : null}
      {step === 2 ? (
        <Card title="Что предлагаем">
          <Field label="Оффер в 1–3 предложениях" hint="Например: «Настраиваю запись клиентов из Instagram в WhatsApp за 3 дня. Первая неделя бесплатно.»"><textarea value={offer} onChange={(e) => setOffer(e.target.value)} /></Field>
          <div className="sp" /><label className="f">Тон</label>
          <div className="tabs">{TONES.map(([id, l]) => <button key={id} className={tone === id ? 'on' : ''} onClick={() => setTone(id)}>{l}</button>)}</div>
        </Card>
      ) : null}
      {step === 3 ? (
        <>
          <Card title="Каналы в порядке приоритета">
            <p className="muted">Каждой компании ELYA напишет в первый доступный канал из списка (например, если нет email — WhatsApp).</p>
            <ul className="list">{channels.map((c, i) => <li key={c} className="row between"><b>{i + 1}. {CHANNELS[c].label}</b><span className="row"><Btn size="small" onClick={() => move(i, -1)} disabled={i === 0}>↑</Btn><Btn size="small" onClick={() => move(i, 1)} disabled={i === channels.length - 1}>↓</Btn><Btn size="small" variant="ghost" onClick={() => toggle(c)}>убрать</Btn></span></li>)}</ul>
            <div className="row">{ALL.filter((c) => !channels.includes(c)).map((c) => <Btn key={c} size="small" onClick={() => toggle(c)}>+ {CHANNELS[c].label}</Btn>)}</div>
            <div className="sp" />
            <label className="check"><input type="checkbox" checked={followups.d3} onChange={(e) => setFollowups({ ...followups, d3: e.target.checked })} />Follow-up через 3 дня</label>
            <label className="check"><input type="checkbox" checked={followups.d7} onChange={(e) => setFollowups({ ...followups, d7: e.target.checked })} />Follow-up через 7 дней</label>
            <p className="hint">Follow-up отменяется сам, если компания ответила.</p>
            <div className="row"><Btn variant="primary" onClick={generate}>Сгенерировать тексты (Gemini)</Btn><Btn variant="ghost" onClick={manual}>Написать вручную</Btn></div>
            <p className="hint">Переменные: {VARIABLES.join(' ')}</p>
          </Card>
          {channels.filter((c) => templates[c]).map((c) => (
            <Card key={c} title={CHANNELS[c].label}>
              <div className="stack">
                {c === 'email' ? <Field label="Тема"><input value={templates[c].subject || ''} onChange={(e) => setT(c, 'subject', e.target.value)} /></Field> : null}
                <Field label={c === 'call' ? 'Скрипт звонка' : 'Первое сообщение'}><textarea value={templates[c].body} onChange={(e) => setT(c, 'body', e.target.value)} /></Field>
                {c !== 'call' && followups.d3 ? <Field label="Follow-up через 3 дня"><textarea value={templates[c].followup3 || ''} onChange={(e) => setT(c, 'followup3', e.target.value)} /></Field> : null}
                {c !== 'call' && followups.d7 ? <Field label="Follow-up через 7 дней"><textarea value={templates[c].followup7 || ''} onChange={(e) => setT(c, 'followup7', e.target.value)} /></Field> : null}
                <details open><summary>Предпросмотр на 3 реальных компаниях</summary>
                  <div className="grid g3">{(match?.sample || []).slice(0, 3).map((co: any) => <div key={co.id} className="note"><b>{co.name}</b>{templates[c].subject ? <div className="hint">Тема: {render(templates[c].subject!, co, { offer, signature })}</div> : null}<div className="pre" style={{ marginTop: 6 }}>{render(templates[c].body, co, { offer, signature })}</div></div>)}</div>
                </details>
              </div>
            </Card>
          ))}
        </>
      ) : null}
      {step === 4 ? (
        <Card title="Проверка и запуск">
          <Field label="Название кампании"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <p style={{ fontSize: '1.25rem', marginTop: 12 }}><b>{plan?.text || 'Считаем…'}</b></p>
          {plan?.skipped ? <p className="warnbox">{plan.skipped} компаний пропущено: у них нет ни одного из выбранных каналов.</p> : null}
          <p className="muted">Каналы: {channels.map((c) => CHANNELS[c].label).join(' → ')}. Лимиты в день берутся из «Профиля».</p>
          <div className="row">
            <Btn onClick={async () => { setErr(null); try { const r = await api('/api/campaigns', { body: { action: 'test', templates, offer, sample: match?.sample?.[0] } }); toast('Тест отправлен на ' + r.to); } catch (e) { setErr(asApiError(e)); } }}>Отправить тест себе</Btn>
            <Btn variant="primary" size="big" onClick={async () => { setErr(null); try { const r = await api('/api/campaigns', { body: { action: 'launch', name, cohort_id: cohortId, filters, offer, tone, channels, templates, followups } }); setLaunched(r.summary); } catch (e) { setErr(asApiError(e)); } }}>Запустить</Btn>
          </div>
        </Card>
      ) : null}
      <div className="row between">
        <Btn disabled={step === 1} onClick={() => setStep(step - 1)}>← Назад</Btn>
        {step < 4 ? <Btn variant="primary" disabled={!canNext} onClick={() => setStep(step + 1)}>Далее →</Btn> : null}
      </div>
      {step === 3 && !canNext ? <p className="hint">Чтобы продолжить, нужны тексты для всех выбранных каналов: сгенерируйте или напишите вручную.</p> : null}
    </div>
  );
}

export default function Page() { return <Suspense fallback={<p className="muted">Загружаем…</p>}><Wizard /></Suspense>; }
