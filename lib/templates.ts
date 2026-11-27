import { phoneDigits } from './phone';

export const VARIABLES = ['{{название}}', '{{район}}', '{{город}}', '{{имя}}', '{{оффер}}', '{{подпись}}'];

export type TplCompany = { name: string; district?: string | null; city?: string | null; contact_name?: string | null };

export function render(tpl: string, c: TplCompany, ctx: { offer: string; signature: string }): string {
  const map: Record<string, string> = {
    'название': c.name || '', 'район': c.district || '', 'город': c.city || '',
    'имя': c.contact_name || '', 'оффер': ctx.offer || '', 'подпись': ctx.signature || '',
  };
  let s = tpl.replace(/\{\{\s*([а-яёa-z_]+)\s*\}\}/gi, (_, k: string) => map[k.toLowerCase()] ?? '');
  // Чистим «Здравствуйте, !» и двойные пробелы, если переменная пустая.
  s = s.replace(/,\s*([!.?])/g, '$1').replace(/\(\s*\)/g, '').replace(/[ \t]{2,}/g, ' ').replace(/ +([,.!?])/g, '$1');
  return s.trim();
}

export const CHANNELS: Record<string, { label: string; short: string; auto: boolean }> = {
  email: { label: 'Email', short: '@', auto: true },
  whatsapp: { label: 'WhatsApp', short: 'WA', auto: false },
  telegram: { label: 'Telegram', short: 'TG', auto: false },
  instagram: { label: 'Instagram', short: 'IG', auto: false },
  linkedin: { label: 'LinkedIn', short: 'in', auto: false },
  tiktok: { label: 'TikTok', short: 'TT', auto: false },
  call: { label: 'Звонок', short: '☎', auto: false },
};

export type ContactCompany = { phone?: string | null; whatsapp?: string | null; email?: string | null; telegram?: string | null; instagram?: string | null; linkedin?: string | null; tiktok?: string | null };

export function hasChannel(c: ContactCompany, ch: string): boolean {
  switch (ch) {
    case 'email': return !!c.email;
    case 'whatsapp': return !!(c.whatsapp || c.phone);
    case 'telegram': return !!c.telegram;
    case 'instagram': return !!c.instagram;
    case 'linkedin': return !!c.linkedin;
    case 'tiktok': return !!c.tiktok;
    case 'call': return !!c.phone;
    default: return false;
  }
}

// Ссылка, которая открывает чат с готовым текстом. Отправку нажимает сам человек.
export function channelLink(ch: string, c: ContactCompany, text = ''): string | null {
  const t = encodeURIComponent(text);
  switch (ch) {
    case 'whatsapp': { const d = phoneDigits(c.whatsapp || c.phone); return d ? `https://wa.me/${d}${text ? '?text=' + t : ''}` : null; }
    case 'telegram': return c.telegram ? `https://t.me/${c.telegram.replace(/^@/, '')}${text ? '?text=' + t : ''}` : null;
    case 'instagram': return c.instagram ? `https://ig.me/m/${c.instagram.replace(/^@/, '')}` : null;
    case 'linkedin': return c.linkedin || null;
    case 'tiktok': return c.tiktok ? `https://www.tiktok.com/@${c.tiktok.replace(/^@/, '')}` : null;
    case 'call': return c.phone ? `tel:${c.phone}` : null;
    case 'email': return c.email ? `mailto:${c.email}` : null;
    default: return null;
  }
}
