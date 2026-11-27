'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, Toasts } from './ui';

const NAV = [
  { href: '/', label: 'Сегодня', ico: '✦' },
  { href: '/queue', label: 'Очередь', ico: '➤' },
  { href: '/contacts', label: 'Контакты', ico: '◉' },
  { href: '/inbox', label: 'Входящие', ico: '✉' },
  { href: '/campaigns', label: 'Кампании', ico: '❖' },
  { href: '/search', label: 'Поиск компаний', ico: '⌕' },
  { href: '/import', label: 'Импорт', ico: '⇪' },
  { href: '/calls', label: 'Звонки', ico: '☎' },
  { href: '/analytics', label: 'Аналитика', ico: '▤' },
  { href: '/connections', label: 'Подключения', ico: '⚙' },
  { href: '/profile', label: 'Профиль', ico: '☺' },
];
const BOTTOM = [NAV[0], NAV[1], NAV[2], NAV[3], { href: '/more', label: 'Ещё', ico: '☰' }];

export function setTheme(t: 'dark' | 'light') {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('elya_theme', t); } catch { /* приватный режим */ }
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const actions = useMemo(() => [
    ...NAV.map((n) => ({ label: 'Открыть: ' + n.label, run: () => router.push(n.href) })),
    { label: 'Новая кампания', run: () => router.push('/campaigns/new') },
    { label: 'Импортировать CSV / Excel', run: () => router.push('/import') },
    { label: 'Найти компании', run: () => router.push('/search') },
    { label: 'Добавить ответ клиента', run: () => router.push('/inbox?add=1') },
    { label: 'Мастер настройки', run: () => router.push('/setup') },
    { label: 'Тема: тёмная', run: () => setTheme('dark') },
    { label: 'Тема: светлая', run: () => setTheme('light') },
  ], [router]);
  const list = actions.filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));
  const run = (i: number) => { list[i]?.run(); onClose(); };
  return (
    <div className="palette-bg" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Быстрые действия">
        <input autoFocus placeholder="Что сделать? (например: кампания, импорт)" value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }}
          onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, list.length - 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); } if (e.key === 'Enter') run(sel); if (e.key === 'Escape') onClose(); }} />
        <div style={{ maxHeight: 360, overflow: 'auto' }}>{list.map((a, i) => <button key={a.label} className={i === sel ? 'sel' : ''} onClick={() => run(i)}>{a.label}</button>)}</div>
      </div>
    </div>
  );
}

export default function Shell({ demo, children }: { demo: boolean; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [palette, setPalette] = useState(false);
  const isOn = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); } };
    window.addEventListener('keydown', k);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const exitDemo = async () => { await api('/api/demo', { body: { on: false } }).catch(() => undefined); router.push('/login'); };
  return (
    <>
      {demo ? (
        <div className="banner" role="status">Это демо, данные не сохраняются <a href="/login" onClick={(e) => { e.preventDefault(); exitDemo(); }}>Войти в рабочее пространство →</a></div>
      ) : null}
      <div className="shell">
        <aside className="side">
          <div className="logo">ELYA<small>личная CRM для аутрича</small></div>
          <nav className="nav">{NAV.map((n) => <Link key={n.href} href={n.href} className={isOn(n.href) ? 'on' : ''}><span className="ico" aria-hidden>{n.ico}</span>{n.label}</Link>)}</nav>
          <div style={{ marginTop: 'auto' }} className="stack">
            <button className="btn ghost small" onClick={() => setPalette(true)}>⌘K — быстрые действия</button>
            <div className="row">
              <button className="btn ghost small" onClick={() => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')}>Сменить тему</button>
              <button className="btn ghost small" onClick={async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined); router.push('/login'); }}>Выйти</button>
            </div>
          </div>
        </aside>
        <main className="main">{children}</main>
      </div>
      <nav className="bottom" aria-label="Главное меню">{BOTTOM.map((n) => <Link key={n.href} href={n.href} className={isOn(n.href) ? 'on' : ''}><span className="ico" aria-hidden>{n.ico}</span>{n.label}</Link>)}</nav>
      {palette ? <Palette onClose={() => setPalette(false)} /> : null}
      <Toasts />
    </>
  );
}
