'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

export type ApiError = { code?: string; what: string; why: string; fix: string; actionLabel?: string; actionHref?: string; details?: string };
export class ApiErr extends Error { e: ApiError; status: number; constructor(e: ApiError, status: number) { super(e.what); this.e = e; this.status = status; } }

export async function api<T = any>(url: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: opts.method || (opts.body || opts.form ? 'POST' : 'GET'), headers: opts.body ? { 'Content-Type': 'application/json' } : undefined, body: opts.form || (opts.body ? JSON.stringify(opts.body) : undefined), cache: 'no-store' });
  } catch {
    throw new ApiErr({ what: 'Нет связи с ELYA', why: 'Интернет пропал или сервер не ответил.', fix: 'Проверьте интернет и попробуйте снова.' }, 0);
  }
  const j = await res.json().catch(() => null);
  if (!res.ok || (j && j.error && typeof j.error === 'object')) {
    throw new ApiErr(j?.error && typeof j.error === 'object' ? j.error : { what: `Сервер ответил ${res.status}`, why: 'Неожиданный ответ.', fix: 'Обновите страницу.' }, res.status);
  }
  return j as T;
}
export const asApiError = (e: unknown): ApiError => (e instanceof ApiErr ? e.e : { what: 'Что-то пошло не так', why: (e as Error)?.message || String(e), fix: 'Обновите страницу.' });

export function useLoad<T = any>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(!!url);
  const reload = useCallback(async () => {
    if (!url) return;
    setLoading(true);
    try { setData(await api<T>(url)); setError(null); } catch (e) { setError(asApiError(e)); } finally { setLoading(false); }
  }, [url]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

// Кнопка, которую нельзя нажать дважды, пока идёт действие.
export function Btn({ variant = 'soft', busy, children, onClick, size, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'soft' | 'ghost' | 'danger'; busy?: boolean; size?: 'big' | 'small' }) {
  const [running, setRunning] = useState(false);
  const isBusy = busy || running;
  return (
    <button {...rest} className={`btn ${variant} ${size || ''} ${rest.className || ''}`} disabled={rest.disabled || isBusy} aria-busy={isBusy}
      onClick={async (ev) => { if (!onClick || isBusy) return; setRunning(true); try { await (onClick as any)(ev); } finally { setRunning(false); } }}>
      {isBusy ? <span className="spark" aria-hidden /> : null}{children}
    </button>
  );
}

export function LinkBtn({ href, children, variant = 'soft', size }: { href: string; children: ReactNode; variant?: string; size?: string }) {
  return <Link href={href} className={`btn ${variant} ${size || ''}`}>{children}</Link>;
}

export function ErrorBox({ error, onRetry }: { error: ApiError | null; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div className="err" role="alert">
      <h3>{error.what}</h3>
      <dl><dt>Почему</dt><dd>{error.why}</dd><dt>Что сделать</dt><dd>{error.fix}</dd></dl>
      {error.details ? <p className="hint mono">{error.details}</p> : null}
      <div className="row" style={{ marginTop: 10 }}>
        {error.actionHref ? <Link className="btn primary small" href={error.actionHref}>{error.actionLabel || 'Исправить'}</Link> : null}
        {onRetry ? <button className="btn ghost small" onClick={onRetry}>Попробовать снова</button> : null}
      </div>
    </div>
  );
}

export function Card({ title, right, children, className, id }: { title?: ReactNode; right?: ReactNode; children?: ReactNode; className?: string; id?: string }) {
  return (
    <section className={`card ${className || ''}`} id={id}>
      {title || right ? <div className="row between" style={{ marginBottom: 10 }}>{title ? <h2 style={{ margin: 0 }}>{title}</h2> : <span />}{right}</div> : null}
      {children}
    </section>
  );
}

export function Badge({ tone = 'info', children }: { tone?: 'ok' | 'warn' | 'err' | 'off' | 'info'; children: ReactNode }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: { label: string; href?: string; onClick?: () => void } }) {
  return (
    <div className="card glam" style={{ textAlign: 'center', padding: 32 }}>
      <h2>{title}</h2>
      {text ? <p className="muted">{text}</p> : null}
      {action ? (action.href ? <LinkBtn href={action.href} variant="primary" size="big">{action.label}</LinkBtn> : <Btn variant="primary" size="big" onClick={action.onClick}>{action.label}</Btn>) : null}
    </div>
  );
}

export function SecretInput({ value, onChange, placeholder, id, disabled }: { value: string; onChange: (v: string) => void; placeholder?: string; id?: string; disabled?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="secret">
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete="off" spellCheck={false} disabled={disabled} />
      <button type="button" className="btn ghost small" onClick={() => setShow(!show)} aria-label={show ? 'Скрыть' : 'Показать'}>{show ? 'Скрыть' : 'Показать'}</button>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <div><label className="f">{label}</label>{children}{hint ? <div className="hint">{hint}</div> : null}</div>;
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); if (open) window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-bg" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="card modal" onClick={(e) => e.stopPropagation()}>
        <div className="row between"><h2 style={{ margin: 0 }}>{title}</h2><button className="btn ghost small" onClick={onClose}>Закрыть</button></div>
        <div className="sp" />{children}
      </div>
    </div>
  );
}

const listeners = new Set<(t: string) => void>();
export const toast = (t: string) => listeners.forEach((l) => l(t));
export function Toasts() {
  const [items, setItems] = useState<{ id: number; t: string }[]>([]);
  const n = useRef(0);
  useEffect(() => {
    const l = (t: string) => { const id = ++n.current; setItems((x) => [...x, { id, t }]); setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4000); };
    listeners.add(l); return () => { listeners.delete(l); };
  }, []);
  return <div className="toasts" aria-live="polite">{items.map((i) => <div key={i.id} className="toast">{i.t}</div>)}</div>;
}

export async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); toast('Скопировано'); return true; } catch { toast('Не удалось скопировать — выделите текст вручную'); return false; }
}

export function Meter({ value, max }: { value: number; max: number }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100));
  return <div className="meter" role="meter" aria-valuenow={value} aria-valuemax={max}><div style={{ width: pct + '%' }} /></div>;
}

export function Leak() {
  return (
    <details className="hint">
      <summary>Как сменить ключ, если он засветился</summary>
      <ol>
        <li>Откройте сервис, где создан ключ, и удалите (отзовите) старый ключ.</li>
        <li>Создайте новый ключ там же.</li>
        <li>Вернитесь сюда, вставьте новый ключ и нажмите «Сохранить и проверить» — старый заменится.</li>
        <li>Никогда не присылайте ключи в чаты и не показывайте на скриншотах.</li>
      </ol>
    </details>
  );
}
