import { body, getOwnerCtx, handler, ok } from '@/lib/api';
import { extractContacts, fetchPage, findContactPage } from '@/lib/enrich';
import { normalizePhone } from '@/lib/phone';

export const maxDuration = 60;

// Проверяем сайты пачками по 5: собираем только публичные контакты и помечаем источник.
export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const { ids = [] } = await body<{ ids: string[] }>(req);
  const { data: list } = await db.from('companies').select('*').in('id', ids.slice(0, 5));
  const results = await Promise.all((list || []).map(async (c: any) => {
    if (!c.website) return { id: c.id, found: 0 };
    let html = await fetchPage(c.website);
    if (!html) return { id: c.id, found: 0, error: 'сайт не открылся' };
    const cp = findContactPage(html, c.website);
    if (cp) { const more = await fetchPage(cp); if (more) html += '\n' + more; }
    const f = extractContacts(html);
    const src = `сайт: ${c.website}`;
    const patch: Record<string, unknown> = {}, sources = { ...(c.sources || {}) };
    const set = (k: string, v?: string | null) => { if (v && !c[k]) { patch[k] = v; sources[k] = src; } };
    set('email', f.emails[0]);
    set('whatsapp', normalizePhone(f.whatsapp[0]));
    set('telegram', f.telegram[0]);
    set('instagram', f.instagram[0]);
    set('linkedin', f.linkedin[0]);
    set('phone', normalizePhone(f.phones[0]));
    if (Object.keys(patch).length) await db.from('companies').update({ ...patch, sources }).eq('id', c.id);
    return { id: c.id, found: Object.keys(patch).length };
  }));
  return ok({ results });
});
