import { normalizePhone, phoneDigits } from './phone';

export const TEMPLATE_HEADERS = ['Компания', 'Город', 'Адрес', 'Сайт', 'Телефон', 'WhatsApp', 'Email', 'Telegram', 'Instagram', 'LinkedIn', 'Комментарий'];

export function templateCsv(): string {
  const example = ['ТОО «Пример»', 'Алматы', 'пр. Абая 10', 'example.kz', '8 (727) 123-45-67', '+7 701 123 45 67', 'info@example.kz', '@example', 'example.kz', '', 'Пример строки — удалите её'];
  return '\uFEFF' + [TEMPLATE_HEADERS, example].map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
const csvCell = (v: string) => (/[;",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);

export const stripBom = (s: string) => s.replace(/^\uFEFF/, '');

export function detectDelimiter(text: string): string {
  const line = stripBom(text).split(/\r?\n/).find((l) => l.trim()) || '';
  const counts: Record<string, number> = { ';': 0, ',': 0, '\t': 0 };
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (!q && ch in counts) counts[ch]++;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1] > 0 ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] : ',';
}

export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = stripBom(input);
  const d = delimiter || detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === d) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''));
}

export type Field = 'name' | 'city' | 'district' | 'address' | 'website' | 'phone' | 'whatsapp' | 'email' | 'telegram' | 'instagram' | 'linkedin' | 'tiktok' | 'contact_name' | 'category' | 'comment';

export const FIELDS: { id: Field; label: string; aliases: string[] }[] = [
  { id: 'name', label: 'Компания', aliases: ['компания', 'название', 'наименование', 'организация', 'company', 'name', 'company name', 'business', 'title'] },
  { id: 'city', label: 'Город', aliases: ['город', 'city', 'town', 'населенный пункт'] },
  { id: 'district', label: 'Район', aliases: ['район', 'district', 'area', 'микрорайон'] },
  { id: 'address', label: 'Адрес', aliases: ['адрес', 'address', 'улица', 'street'] },
  { id: 'website', label: 'Сайт', aliases: ['сайт', 'website', 'web', 'site', 'url', 'веб-сайт', 'вебсайт'] },
  { id: 'phone', label: 'Телефон', aliases: ['телефон', 'phone', 'тел', 'тел.', 'tel', 'номер', 'phone number', 'мобильный'] },
  { id: 'whatsapp', label: 'WhatsApp', aliases: ['whatsapp', 'ватсап', 'вотсап', 'вацап', 'wa', 'whats app'] },
  { id: 'email', label: 'Email', aliases: ['email', 'e-mail', 'почта', 'эл. почта', 'электронная почта', 'mail', 'емейл'] },
  { id: 'telegram', label: 'Telegram', aliases: ['telegram', 'телеграм', 'телеграмм', 'tg'] },
  { id: 'instagram', label: 'Instagram', aliases: ['instagram', 'инстаграм', 'insta', 'ig', 'инста'] },
  { id: 'linkedin', label: 'LinkedIn', aliases: ['linkedin', 'линкедин', 'linked in'] },
  { id: 'tiktok', label: 'TikTok', aliases: ['tiktok', 'тикток', 'tik tok'] },
  { id: 'contact_name', label: 'Контактное лицо', aliases: ['контакт', 'контактное лицо', 'имя', 'contact', 'contact name', 'фио', 'лпр'] },
  { id: 'category', label: 'Категория', aliases: ['категория', 'category', 'рубрика', 'сфера'] },
  { id: 'comment', label: 'Комментарий', aliases: ['комментарий', 'comment', 'заметка', 'notes', 'note', 'примечание', 'описание'] },
];

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[_*:]/g, ' ').replace(/\s+/g, ' ').trim();

export function autoMap(headers: string[]): (Field | '')[] {
  const used = new Set<Field>();
  return headers.map((h) => {
    const n = norm(h);
    let hit = FIELDS.find((f) => !used.has(f.id) && f.aliases.some((a) => norm(a) === n));
    if (!hit) hit = FIELDS.find((f) => !used.has(f.id) && f.aliases.some((a) => a.length > 3 && n.includes(norm(a))));
    if (hit) { used.add(hit.id); return hit.id; }
    return '';
  });
}

export type CompanyInput = Partial<Record<Field, string>>;

export function normalizeWebsite(v?: string): string | undefined {
  if (!v) return undefined;
  let s = v.trim();
  if (!s || /^(-|нет|no)$/i.test(s)) return undefined;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return u.origin + (u.pathname === '/' ? '' : u.pathname); } catch { return undefined; }
}
export function domainOf(v?: string | null): string | null {
  if (!v) return null;
  try { return new URL(/^https?:/i.test(v) ? v : 'https://' + v).hostname.replace(/^www\./, '').toLowerCase(); } catch { return null; }
}
export const normalizeEmail = (v?: string) => {
  const s = (v || '').trim().toLowerCase().replace(/^mailto:/, '');
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : undefined;
};
export function normalizeHandle(v: string | undefined, host: string): string | undefined {
  if (!v) return undefined;
  let s = v.trim();
  if (!s) return undefined;
  const m = s.match(new RegExp(host.replace('.', '\\.') + '/(?:@)?([A-Za-z0-9_.-]+)', 'i'));
  if (m) s = m[1];
  s = s.replace(/^@/, '').replace(/\/$/, '');
  return /^[A-Za-z0-9_.-]{2,64}$/.test(s) ? s : undefined;
}
export function normalizeLinkedin(v?: string): string | undefined {
  if (!v || !v.trim()) return undefined;
  const s = v.trim();
  if (/linkedin\.com\//i.test(s)) return s.startsWith('http') ? s : 'https://' + s.replace(/^\/+/, '');
  return undefined;
}

export function cleanCompany(r: CompanyInput): CompanyInput {
  return {
    ...r,
    name: (r.name || '').trim(),
    phone: normalizePhone(r.phone) || undefined,
    whatsapp: normalizePhone(r.whatsapp) || undefined,
    email: normalizeEmail(r.email),
    website: normalizeWebsite(r.website),
    telegram: normalizeHandle(r.telegram, 't.me'),
    instagram: normalizeHandle(r.instagram, 'instagram.com'),
    tiktok: normalizeHandle(r.tiktok, 'tiktok.com'),
    linkedin: normalizeLinkedin(r.linkedin),
  };
}

export function rowsToCompanies(rows: string[][], mapping: (Field | '')[]): CompanyInput[] {
  return rows.map((row) => {
    const o: CompanyInput = {};
    mapping.forEach((f, i) => { if (f && row[i] !== undefined && row[i] !== '') o[f] = o[f] ? o[f] + ' ' + row[i] : row[i]; });
    return cleanCompany(o);
  });
}

export const hasContacts = (c: CompanyInput) => !!(c.phone || c.whatsapp || c.email || c.telegram || c.instagram || c.linkedin || c.website || c.tiktok);

export function dedupeKeys(c: { phone?: string | null; whatsapp?: string | null; email?: string | null; website?: string | null }): string[] {
  const k: string[] = [];
  if (c.phone) k.push('p:' + phoneDigits(c.phone));
  if (c.whatsapp) k.push('p:' + phoneDigits(c.whatsapp));
  if (c.email) k.push('e:' + c.email.toLowerCase());
  const d = domainOf(c.website);
  if (d) k.push('d:' + d);
  return k;
}

export type ImportReport = { added: number; duplicates: number; noContacts: number; noName: number };

export function planImport(items: CompanyInput[], existing: { phone?: string | null; whatsapp?: string | null; email?: string | null; website?: string | null }[]) {
  const seen = new Set<string>();
  for (const e of existing) dedupeKeys(e).forEach((k) => seen.add(k));
  const toInsert: CompanyInput[] = [];
  const report: ImportReport = { added: 0, duplicates: 0, noContacts: 0, noName: 0 };
  for (const c of items) {
    if (!c.name) { report.noName++; continue; }
    if (!hasContacts(c)) { report.noContacts++; continue; }
    const keys = dedupeKeys(c);
    if (keys.some((k) => seen.has(k))) { report.duplicates++; continue; }
    keys.forEach((k) => seen.add(k));
    toInsert.push(c);
  }
  report.added = toInsert.length;
  return { toInsert, report };
}
