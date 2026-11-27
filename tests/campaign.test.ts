import { describe, expect, it } from 'vitest';
import { nextEmailDelayMs, pickChannel, planCampaign, pluralDays } from '@/lib/schedule';
import { channelLink, render } from '@/lib/templates';
import { extractContacts } from '@/lib/enrich';
import { parseUpdate } from '@/lib/telegram';

describe('кампании', () => {
  it('42 компании, 25 в день → 2 дня', () => {
    const cs = Array.from({ length: 42 }, (_, i) => ({ id: 'c' + i, email: `a${i}@x.kz` }));
    const p = planCampaign(cs, ['email', 'whatsapp'], { email: 25 }, '2026-12-01', { d3: true, d7: false });
    expect(p.total).toBe(42); expect(p.perDay).toBe(25); expect(p.days).toBe(2);
    expect(`${p.total} компаний, ${p.perDay} в день, займёт ${pluralDays(p.days)}`).toBe('42 компаний, 25 в день, займёт 2 дня');
    const first = p.items.filter((i) => i.step === 0);
    expect(first.filter((i) => i.scheduled_for === '2026-12-01')).toHaveLength(25);
    expect(p.items.find((i) => i.company_id === 'c0' && i.step === 1)!.scheduled_for).toBe('2026-12-04');
  });
  it('канал по приоритету: нет email → WhatsApp → звонок', () => {
    expect(pickChannel({ phone: '+77011234567' }, ['email', 'whatsapp', 'call'])).toBe('whatsapp');
    expect(pickChannel({ email: 'a@b.kz', phone: '+7' }, ['email', 'whatsapp'])).toBe('email');
    expect(pickChannel({}, ['email'])).toBeNull();
  });
  it('пауза между письмами 60–180 с', () => {
    expect(nextEmailDelayMs(() => 0)).toBe(60_000);
    expect(nextEmailDelayMs(() => 1)).toBe(180_000);
  });
  it('переменные шаблона и пустое имя', () => {
    const t = 'Здравствуйте, {{имя}}! Пишу в {{название}} ({{район}}). {{оффер}}\n{{подпись}}';
    expect(render(t, { name: 'Смайл', district: 'Медеуский', contact_name: 'Айгерим' }, { offer: 'Оффер.', signature: 'Эльвира' })).toBe('Здравствуйте, Айгерим! Пишу в Смайл (Медеуский). Оффер.\nЭльвира');
    expect(render('Здравствуйте, {{имя}}!', { name: 'X' }, { offer: '', signature: '' })).toBe('Здравствуйте!');
  });
  it('WhatsApp открывается с готовым текстом', () => {
    expect(channelLink('whatsapp', { phone: '+77011234567' }, 'Привет мир')).toBe('https://wa.me/77011234567?text=%D0%9F%D1%80%D0%B8%D0%B2%D0%B5%D1%82%20%D0%BC%D0%B8%D1%80');
    expect(channelLink('call', { phone: '+77272223344' })).toBe('tel:+77272223344');
  });
  it('обогащение: только публичные контакты со страницы', () => {
    const f = extractContacts('<a href="mailto:info@clinic.kz">x</a> logo@2x.png <a href="https://wa.me/77011234567">wa</a> <a href="https://t.me/clinic_kz">tg</a> <a href="https://t.me/share/url?x">s</a> <a href="https://instagram.com/clinic.kz/">ig</a> <a href="https://www.linkedin.com/company/clinic">in</a>');
    expect(f.emails).toEqual(['info@clinic.kz']);
    expect(f.whatsapp).toEqual(['+77011234567']);
    expect(f.telegram).toEqual(['clinic_kz']);
    expect(f.instagram).toEqual(['clinic.kz']);
    expect(f.linkedin[0]).toContain('linkedin.com/company/clinic');
  });
  it('Telegram-бот: пересланный ответ клиента', () => {
    const p = parseUpdate({ update_id: 5, message: { message_id: 1, date: 1700000000, chat: { id: 10 }, from: { id: 10 }, text: 'Да, интересно', forward_origin: { type: 'user', sender_user: { id: 2, username: 'smile_kz', first_name: 'Smile' } } } });
    expect(p!.isForward).toBe(true);
    expect(p!.username).toBe('smile_kz');
  });
});
