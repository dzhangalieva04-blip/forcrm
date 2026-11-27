// Достаём ПУБЛИЧНЫЕ контакты со страницы сайта компании.
export type Found = { emails: string[]; whatsapp: string[]; telegram: string[]; instagram: string[]; linkedin: string[]; phones: string[] };

const uniq = (a: string[]) => [...new Set(a.filter(Boolean))];
const BAD_TG = new Set(['share', 'joinchat', 'addstickers', 'proxy', 'iv', 's', 'c']);
const BAD_IG = new Set(['p', 'reel', 'reels', 'explore', 'stories', 'accounts', 'tv', 'about', 'developer', 'legal']);

export function extractContacts(html: string): Found {
  const h = html.replace(/&#64;|&commat;/g, '@').replace(/\[at\]|\(at\)/gi, '@');
  const emails = uniq([...h.matchAll(/(?:mailto:)?([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,24})/g)]
    .map((m) => m[1].toLowerCase())
    .filter((e) => !/\.(png|jpe?g|gif|webp|svg|css|js)$/i.test(e) && !/(sentry|wixpress|example\.com|domain\.com|email\.com)/i.test(e)));
  const whatsapp = uniq([
    ...[...h.matchAll(/wa\.me\/\+?(\d{10,15})/gi)].map((m) => '+' + m[1]),
    ...[...h.matchAll(/api\.whatsapp\.com\/send\/?\?phone=\+?(\d{10,15})/gi)].map((m) => '+' + m[1]),
  ]);
  const telegram = uniq([...h.matchAll(/(?:t|telegram)\.me\/([A-Za-z0-9_]{4,32})/gi)].map((m) => m[1]).filter((u) => !BAD_TG.has(u.toLowerCase())));
  const instagram = uniq([...h.matchAll(/instagram\.com\/([A-Za-z0-9_.]{2,30})/gi)].map((m) => m[1].replace(/\.$/, '')).filter((u) => !BAD_IG.has(u.toLowerCase())));
  const linkedin = uniq([...h.matchAll(/(https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:company|in)\/[A-Za-z0-9_%-]+)/gi)].map((m) => m[1]));
  const phones = uniq([...h.matchAll(/href=["']tel:([+\d\s()-]{7,20})["']/gi)].map((m) => m[1].replace(/[^\d+]/g, '')));
  return { emails: emails.slice(0, 5), whatsapp: whatsapp.slice(0, 3), telegram: telegram.slice(0, 3), instagram: instagram.slice(0, 3), linkedin: linkedin.slice(0, 3), phones: phones.slice(0, 3) };
}

export function findContactPage(html: string, base: string): string | null {
  const m = [...html.matchAll(/href=["']([^"'#]+)["'][^>]*>([^<]{0,40})</gi)]
    .find((x) => /contact|kontakt|контакт|svyaz|связ/i.test(x[1] + ' ' + x[2]));
  if (!m) return null;
  try { const u = new URL(m[1], base); return u.host === new URL(base).host ? u.toString() : null; } catch { return null; }
}

export async function fetchPage(url: string, timeoutMs = 8000): Promise<string | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ELYA-CRM/3; public contacts check)', Accept: 'text/html,*/*;q=0.8', 'Accept-Language': 'ru,en;q=0.8' } });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('html')) return null;
    const text = await res.text();
    return text.slice(0, 1_500_000);
  } catch { return null; } finally { clearTimeout(t); }
}
