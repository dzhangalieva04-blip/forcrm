// Демо-данные. Показываются ТОЛЬКО если пользователь сам нажал «Посмотреть демо».
const today = new Date().toISOString().slice(0, 10);
export const demoCohorts = [{ id: 'c1', name: 'Стоматологии Алматы · ноябрь', created_at: today }, { id: 'c2', name: 'Детсады Бостандык', created_at: today }];
export const demoCompanies = [
  { id: 'd1', cohort_id: 'c1', name: 'Dental Lux', city: 'Алматы', district: 'Медеуский', phone: '+77271234567', whatsapp: '+77011234567', email: 'info@dentallux.kz', website: 'https://dentallux.kz', stage: 'contacted', instagram: 'dentallux', telegram: null, linkedin: null, tiktok: null, comment: '', do_not_contact: false, sources: { email: 'сайт' }, contact_name: 'Айгерим' },
  { id: 'd2', cohort_id: 'c1', name: 'Smile Clinic', city: 'Алматы', district: 'Бостандыкский', phone: '+77272223344', whatsapp: null, email: 'hello@smile.kz', website: null, stage: 'replied', instagram: null, telegram: 'smileclinic', linkedin: null, tiktok: null, comment: 'Просили прислать КП', do_not_contact: false, sources: {}, contact_name: null },
  { id: 'd3', cohort_id: 'c1', name: 'Стоматология «Жемчуг»', city: 'Алматы', district: 'Алмалинский', phone: '+77273334455', whatsapp: '+77013334455', email: null, website: null, stage: 'new', instagram: null, telegram: null, linkedin: null, tiktok: null, comment: '', do_not_contact: false, sources: {}, contact_name: null },
  { id: 'd4', cohort_id: 'c2', name: 'Детский сад «Солнышко»', city: 'Алматы', district: 'Бостандыкский', phone: '+77275556677', whatsapp: '+77015556677', email: 'sun@kids.kz', website: null, stage: 'call', instagram: null, telegram: null, linkedin: null, tiktok: null, comment: 'Созвон в пятницу', do_not_contact: false, sources: {}, contact_name: 'Гульнара' },
  { id: 'd5', cohort_id: 'c2', name: 'Kids Garden', city: 'Алматы', district: 'Бостандыкский', phone: '+77276667788', whatsapp: null, email: 'kg@kids.kz', website: null, stage: 'deal', instagram: null, telegram: null, linkedin: null, tiktok: null, comment: '', do_not_contact: false, sources: {}, contact_name: null },
  { id: 'd6', cohort_id: 'c2', name: 'Монтессори-центр «Ақбота»', city: 'Алматы', district: 'Бостандыкский', phone: '+77277778899', whatsapp: null, email: null, website: null, stage: 'lost', instagram: null, telegram: null, linkedin: null, tiktok: null, comment: '', do_not_contact: true, sources: {}, contact_name: null },
];
export const demoQueue = [
  { id: 'q1', channel: 'whatsapp', status: 'pending', step: 0, scheduled_for: today, subject: null, body: 'Здравствуйте! Это Эльвира. Помогаю клиникам Алматы получать записи из Instagram…', company: demoCompanies[2] },
  { id: 'q2', channel: 'email', status: 'pending', step: 0, scheduled_for: today, subject: 'Записи для Dental Lux', body: 'Здравствуйте, Айгерим! …', company: demoCompanies[0] },
  { id: 'q3', channel: 'call', status: 'pending', step: 0, scheduled_for: today, subject: null, body: '', company: demoCompanies[3] },
];
export const demoInbox = [
  { id: 'm1', channel: 'email', direction: 'in', body: 'Здравствуйте! Интересно, пришлите, пожалуйста, коммерческое предложение.', subject: 'Re: Записи', created_at: new Date().toISOString(), ai_stage: 'interest', ai_draft: 'Спасибо! Отправляю КП во вложении…', handled: false, company: demoCompanies[1] },
];
export const demoToday = { toSend: 12, replied: 3, callsToday: 5, followups: 4, hasCompanies: true, gemini: { used: 14, limit: 20 }, tasks: [] };
export const demoAnalytics = {
  byChannel: [{ key: 'Email', sent: 40, replied: 6 }, { key: 'WhatsApp', sent: 25, replied: 7 }, { key: 'Звонок', sent: 10, replied: 3 }],
  byCohort: [{ key: 'Стоматологии Алматы · ноябрь', sent: 50, replied: 9 }, { key: 'Детсады Бостандык', sent: 25, replied: 7 }],
  byTemplate: [{ key: 'Стоматологии · WhatsApp · первое', sent: 20, replied: 6 }],
  best: { key: 'Стоматологии · WhatsApp · первое', sent: 20, replied: 6 },
};
