import { describe, expect, it } from 'vitest';
import { autoMap, detectDelimiter, parseCsv, planImport, rowsToCompanies, templateCsv, TEMPLATE_HEADERS } from '@/lib/csv';
import { normalizePhone } from '@/lib/phone';

describe('импорт таблиц', () => {
  it('CSV из Excel: BOM и точка с запятой', () => {
    const text = '\uFEFFКомпания;Телефон;Email\r\n"ТОО ""Ромашка""";8 (701) 123-45-67;INFO@romashka.kz\r\nСмайл;+7 727 222 33 44;\r\n';
    const rows = parseCsv(text);
    expect(rows[0]).toEqual(['Компания', 'Телефон', 'Email']);
    expect(rows[1][0]).toBe('ТОО "Ромашка"');
    expect(rows.length).toBe(3);
  });
  it('CSV с запятой и вставка из Google Таблиц (табуляция)', () => {
    expect(detectDelimiter('a,b,c\n1,2,3')).toBe(',');
    expect(detectDelimiter('Компания\tТелефон\nА\t1')).toBe('\t');
    expect(parseCsv('Компания\tТелефон\nА\t87011234567')[1]).toEqual(['А', '87011234567']);
  });
  it('сопоставляет колонки по названиям (рус/англ)', () => {
    expect(autoMap(['Компания', 'Phone', 'E-mail', 'Сайт', 'WhatsApp', 'Комментарий', 'что-то'])).toEqual(['name', 'phone', 'email', 'website', 'whatsapp', 'comment', '']);
    expect(autoMap(TEMPLATE_HEADERS)).not.toContain('');
  });
  it('нормализует телефоны к +7XXXXXXXXXX', () => {
    expect(normalizePhone('8 (701) 123-45-67')).toBe('+77011234567');
    expect(normalizePhone('+7 727 222 33 44')).toBe('+77272223344');
    expect(normalizePhone('7011234567')).toBe('+77011234567');
    expect(normalizePhone('123')).toBeNull();
  });
  it('пропускает дубликаты и строки без контактов, считает отчёт', () => {
    const rows = parseCsv('Компания;Телефон;Email;Сайт\nА;87011234567;;\nБ;+7 701 123 45 67;;\nВ;;b@b.kz;\nГ;;;\nД;;;https://www.d.kz\nЕ;;;d.kz/about');
    const items = rowsToCompanies(rows.slice(1), autoMap(rows[0]));
    const { report, toInsert } = planImport(items, [{ email: 'b@b.kz' }]);
    expect(report).toEqual({ added: 2, duplicates: 3, noContacts: 1, noName: 0 });
    expect(toInsert.map((x) => x.name)).toEqual(['А', 'Д']);
  });
  it('шаблон: BOM, разделитель «;», все колонки', () => {
    const t = templateCsv();
    expect(t.startsWith('\uFEFF')).toBe(true);
    expect(parseCsv(t)[0]).toEqual(TEMPLATE_HEADERS);
  });
});
