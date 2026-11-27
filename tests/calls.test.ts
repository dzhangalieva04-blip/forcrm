import { describe, expect, it } from 'vitest';
import { buildAgentPrompt, buildFirstMessage, canAiCall, estimateCost, mandatoryIntro, toGenitive, wantsHuman, wantsStop, type AiCallCheck } from '@/lib/calls';

// Среда, 26.11.2026, 12:00 по Алматы (UTC+5) = 07:00 UTC
const WED_NOON = new Date('2026-11-25T07:00:00Z');
const base: AiCallCheck = { now: WED_NOON, tz: 'Asia/Almaty', hours: { from: 10, to: 18, weekdays: [1, 2, 3, 4, 5] }, enabled: true, keysReady: true, consent: true, phone: '+77272223344', doNotContact: false, stopListed: false, lastAiCallAt: null, todayCount: 0, dailyLimit: 5, spentUsd: 0, budgetUsd: 3, nextCostUsd: 0.3, confirmedOrgNumber: true };

describe('звонки', () => {
  it('обязательная первая фраза — всегда в начале и не убирается', () => {
    const fn = toGenitive('Эльвира Джангалиева');
    expect(fn).toBe('Эльвиры Джангалиевой');
    expect(mandatoryIntro(fn)).toBe('Здравствуйте, это голосовой ассистент Эльвиры Джангалиевой.');
    expect(buildFirstMessage(fn, '', false)).toBe('Здравствуйте, это голосовой ассистент Эльвиры Джангалиевой.');
    expect(buildFirstMessage(fn, 'Удобно говорить?', true)).toBe('Здравствуйте, это голосовой ассистент Эльвиры Джангалиевой. Разговор записывается. Удобно говорить?');
  });
  it('ассистент обязан говорить правду о том, что он робот', () => {
    const p = buildAgentPrompt({ ownerName: 'Эльвиры', offer: 'o', script: 's', companyName: 'X', record: false });
    expect(p).toMatch(/вы робот/);
    expect(p).toMatch(/Не называй цен/);
  });
  it('можно звонить в рабочее время', () => { expect(canAiCall(base)).toEqual({ ok: true }); });
  it('без ключей / выключено / без согласия — нельзя', () => {
    expect(canAiCall({ ...base, keysReady: false }).ok).toBe(false);
    expect(canAiCall({ ...base, enabled: false }).ok).toBe(false);
    expect(canAiCall({ ...base, consent: false }).ok).toBe(false);
  });
  it('только номер организации, подтверждённый вручную', () => { expect(canAiCall({ ...base, confirmedOrgNumber: false }).ok).toBe(false); });
  it('нерабочее время и выходные', () => {
    expect(canAiCall({ ...base, now: new Date('2026-11-25T14:00:00Z') }).ok).toBe(false); // 19:00
    expect(canAiCall({ ...base, now: new Date('2026-11-28T07:00:00Z') }).ok).toBe(false); // суббота
  });
  it('не чаще раза в 14 дней в одну компанию', () => {
    expect(canAiCall({ ...base, lastAiCallAt: new Date(WED_NOON.getTime() - 5 * 86400_000).toISOString() }).ok).toBe(false);
    expect(canAiCall({ ...base, lastAiCallAt: new Date(WED_NOON.getTime() - 15 * 86400_000).toISOString() }).ok).toBe(true);
  });
  it('стоп-лист, дневной лимит и автостоп бюджета', () => {
    expect(canAiCall({ ...base, stopListed: true }).ok).toBe(false);
    expect(canAiCall({ ...base, todayCount: 5 }).ok).toBe(false);
    const r = canAiCall({ ...base, spentUsd: 2.9 });
    expect(r.ok).toBe(false);
  });
  it('оценка стоимости: 15 звонков × 2 мин × $0.15', () => { expect(estimateCost(15, 2, 0.15)).toBe(4.5); });
  it('распознаёт «не звоните» и просьбу позвать человека', () => {
    expect(wantsStop('Собеседник: больше не звоните нам')).toBe(true);
    expect(wantsHuman('Соедините с живым человеком')).toBe(true);
    expect(wantsStop('Да, интересно')).toBe(false);
  });
});
