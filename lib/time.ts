export const DEFAULT_TZ = 'Asia/Almaty';

function parts(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}

export function dateIn(d: Date, tz = DEFAULT_TZ): string {
  const o = parts(d, tz);
  return `${o.year}-${o.month}-${o.day}`;
}
export const todayIn = (tz = DEFAULT_TZ, now = new Date()) => dateIn(now, tz);
export const monthIn = (tz = DEFAULT_TZ, now = new Date()) => todayIn(tz, now).slice(0, 7);

export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const WD: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function localClock(d: Date, tz = DEFAULT_TZ) {
  const o = parts(d, tz);
  return { weekday: WD[o.weekday] ?? 0, hour: Number(o.hour), minute: Number(o.minute) };
}

export function withinHours(d: Date, tz: string, h: { from: number; to: number; weekdays: number[] }): boolean {
  const c = localClock(d, tz);
  const mins = c.hour * 60 + c.minute;
  return h.weekdays.includes(c.weekday) && mins >= h.from * 60 && mins < h.to * 60;
}

export function fmtDateTime(iso: string | null | undefined, tz = DEFAULT_TZ) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('ru-RU', { timeZone: tz, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}
