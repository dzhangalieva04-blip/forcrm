import { withinHours } from './time';

// Первая фраза ВСЕГДА собирается сервером — пользователь может дописать продолжение, но не убрать её.
export const mandatoryIntro = (fullName: string) => `Здравствуйте, это голосовой ассистент ${fullName.trim() || 'Эльвиры Джангалиевой'}.`;

export function buildFirstMessage(fullNameGenitive: string, suffix: string, record: boolean): string {
  return [mandatoryIntro(fullNameGenitive), record ? 'Разговор записывается.' : '', (suffix || '').trim()].filter(Boolean).join(' ');
}

export function toGenitive(fullName: string): string {
  // «Эльвира Джангалиева» → «Эльвиры Джангалиевой» (для женских имён на -а/-я).
  return fullName.trim().split(/\s+/).map((w) => {
    if (/ова$|ева$|ина$|ая$/i.test(w)) return w.replace(/а$/i, 'ой').replace(/ая$/i, 'ой');
    if (/[^и]а$/i.test(w)) return w.replace(/а$/i, 'ы');
    if (/я$/i.test(w)) return w.replace(/я$/i, 'и');
    return w;
  }).join(' ');
}

export function buildAgentPrompt(p: { ownerName: string; offer: string; script: string; companyName: string; record: boolean }): string {
  return [
    `Ты — голосовой ассистент, который звонит от имени ${p.ownerName} в компанию «${p.companyName}». Говори по-русски (если собеседник говорит по-казахски — коротко извинись и продолжи по-русски или предложи, чтобы ${p.ownerName} перезвонила лично).`,
    'ЖЁСТКИЕ ПРАВИЛА:',
    '1. Ты всегда честно говоришь, что ты голосовой ассистент. На вопрос «вы робот?» или «это живой человек?» отвечай: «Да, я голосовой ассистент, не человек».',
    p.record ? '2. Разговор записывается — если спросят, подтверди это.' : '2. Разговор не записывается.',
    '3. Не называй цен, скидок, сроков и условий, которых нет в скрипте ниже. На такие вопросы отвечай: «Это лучше уточнить лично, я передам ваш вопрос».',
    '4. Если просят больше не звонить — вежливо извинись, скажи, что номер больше не будет использоваться, и заверши звонок.',
    '5. Если просят соединить с человеком — скажи, что лично перезвонят сегодня, и заверши звонок.',
    '6. Цель: коротко рассказать оффер, ответить на базовые вопросы и договориться о встрече или об отправке информации (спроси удобный канал: WhatsApp или почта).',
    '7. Говори коротко, дружелюбно, без давления. Звонок не дольше 3 минут.',
    `ОФФЕР: ${p.offer}`,
    `СКРИПТ: ${p.script}`,
  ].join('\n');
}

export function estimateCost(calls: number, avgMinutes: number, ratePerMinUsd: number): number {
  return Math.round(calls * avgMinutes * ratePerMinUsd * 100) / 100;
}

export type AiCallCheck = {
  now: Date; tz: string; hours: { from: number; to: number; weekdays: number[] };
  enabled: boolean; keysReady: boolean; consent: boolean;
  phone: string | null | undefined; doNotContact: boolean; stopListed: boolean;
  lastAiCallAt: string | null | undefined; todayCount: number; dailyLimit: number;
  spentUsd: number; budgetUsd: number; nextCostUsd: number; confirmedOrgNumber: boolean;
};

export function canAiCall(c: AiCallCheck): { ok: true } | { ok: false; reason: string } {
  if (!c.keysReady) return { ok: false, reason: 'AI-звонки не подключены: нужны ключи голоса и телефонии в «Подключениях».' };
  if (!c.enabled) return { ok: false, reason: 'AI-звонки выключены. Включите их в «Подключениях → Звонки», когда будете готовы платить по минутам.' };
  if (!c.consent) return { ok: false, reason: 'Нет согласия на копию голоса. Запишите голос и поставьте галочку согласия.' };
  if (!c.phone) return { ok: false, reason: 'У компании нет номера организации в карточке.' };
  if (!c.confirmedOrgNumber) return { ok: false, reason: 'Подтвердите, что это номер организации, а не личный мобильный.' };
  if (c.doNotContact || c.stopListed) return { ok: false, reason: 'Компания в стоп-листе — звонить нельзя.' };
  if (!withinHours(c.now, c.tz, c.hours)) return { ok: false, reason: `Сейчас нерабочее время. AI-звонки — только по будням с ${c.hours.from}:00 до ${c.hours.to}:00 по Алматы.` };
  if (c.lastAiCallAt && c.now.getTime() - new Date(c.lastAiCallAt).getTime() < 14 * 86400_000) return { ok: false, reason: 'В эту компанию уже был AI-звонок за последние 14 дней.' };
  if (c.todayCount >= c.dailyLimit) return { ok: false, reason: `Дневной лимит AI-звонков исчерпан (${c.todayCount} из ${c.dailyLimit}).` };
  if (c.spentUsd + c.nextCostUsd > c.budgetUsd) return { ok: false, reason: `Месячный бюджет почти исчерпан: потрачено ~$${c.spentUsd.toFixed(2)} из $${c.budgetUsd.toFixed(2)}. Звонки остановлены автоматически.` };
  return { ok: true };
}

const STOP_RE = /(не звоните|больше не звон|удалите (наш )?номер|не беспокойте|уберите из базы)/i;
const HUMAN_RE = /(живо(й|го) человек|соедините|позовите|хочу поговорить с (ней|эльвир)|перезвоните (лично|сами))/i;
export const wantsStop = (t: string) => STOP_RE.test(t);
export const wantsHuman = (t: string) => HUMAN_RE.test(t);
