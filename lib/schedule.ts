import { hasChannel, type ContactCompany } from './templates';
import { addDays } from './time';

export type PlanCompany = ContactCompany & { id: string };
export type PlanItem = { company_id: string; channel: string; step: number; scheduled_for: string };

export function pickChannel(c: ContactCompany, priority: string[]): string | null {
  return priority.find((ch) => hasChannel(c, ch)) || null;
}

// Каждая компания получает первый доступный канал из списка приоритета.
// По каждому каналу соблюдается дневной лимит; follow-up — через 3 и 7 дней тем же каналом.
export function planCampaign(companies: PlanCompany[], priority: string[], limits: Record<string, number>, start: string, followups: { d3: boolean; d7: boolean }) {
  const perChannel: Record<string, number> = {};
  const items: PlanItem[] = [];
  const skipped: string[] = [];
  for (const c of companies) {
    const ch = pickChannel(c, priority);
    if (!ch) { skipped.push(c.id); continue; }
    const idx = perChannel[ch] = (perChannel[ch] ?? -1) + 1;
    const limit = Math.max(1, limits[ch] ?? 10);
    const day = Math.floor(idx / limit);
    const date = addDays(start, day);
    items.push({ company_id: c.id, channel: ch, step: 0, scheduled_for: date });
    if (ch !== 'call') {
      if (followups.d3) items.push({ company_id: c.id, channel: ch, step: 1, scheduled_for: addDays(date, 3) });
      if (followups.d7) items.push({ company_id: c.id, channel: ch, step: 2, scheduled_for: addDays(date, 7) });
    }
  }
  const counts = Object.fromEntries(Object.entries(perChannel).map(([k, v]) => [k, v + 1]));
  const perDay = Object.entries(counts).reduce((s, [k, n]) => s + Math.min(n, Math.max(1, limits[k] ?? 10)), 0);
  const days = Object.entries(counts).reduce((m, [k, n]) => Math.max(m, Math.ceil(n / Math.max(1, limits[k] ?? 10))), 0);
  return { items, skipped, counts, perDay, days, total: companies.length - skipped.length };
}

export function pluralDays(n: number) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} день`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} дня`;
  return `${n} дней`;
}

// Пауза между письмами 60–180 секунд.
export const nextEmailDelayMs = (rand = Math.random) => Math.round((60 + rand() * 120) * 1000);
