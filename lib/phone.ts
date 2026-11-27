// Приводим телефоны к виду +7XXXXXXXXXX (Казахстан/Россия), остальные страны — +<цифры>.
export function normalizePhone(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const plus = s.startsWith('+');
  let d = s.replace(/\D/g, '');
  if (!d) return null;
  if (d.length === 11 && (d[0] === '8' || d[0] === '7')) return '+7' + d.slice(1);
  if (d.length === 10 && !plus) return '+7' + d;
  if (plus && d.length >= 10 && d.length <= 15) return '+' + d;
  if (d.length >= 11 && d.length <= 15) return '+' + d;
  return null;
}

export const phoneDigits = (p: string | null | undefined) => (p ? p.replace(/\D/g, '') : '');
// Мобильные Казахстана: +7 7xx …
export const isKzMobile = (p: string | null | undefined) => !!p && /^\+77\d{9}$/.test(p);
