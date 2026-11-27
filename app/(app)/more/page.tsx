import Link from 'next/link';

const ITEMS = [
  ['/campaigns', 'Кампании'], ['/search', 'Поиск компаний'], ['/import', 'Импорт таблицы'], ['/calls', 'Звонки'],
  ['/analytics', 'Аналитика'], ['/connections', 'Подключения'], ['/profile', 'Профиль'], ['/setup', 'Мастер настройки'],
];
export default function More() {
  return (
    <div className="stack">
      <h1>Ещё</h1>
      <div className="grid g2">{ITEMS.map(([h, l]) => <Link key={h} href={h} className="card" style={{ textDecoration: 'none', color: 'var(--text)', fontWeight: 700 }}>{l} →</Link>)}</div>
    </div>
  );
}
