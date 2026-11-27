import { STAGES, stageLabel } from './stages';

const V = '2022-06-28';
const H = (t: string) => ({ Authorization: `Bearer ${t}`, 'Notion-Version': V, 'Content-Type': 'application/json' });

async function n<T>(token: string, path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch('https://api.notion.com/v1' + path, { method, headers: H(token), body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Notion ${res.status}: ${j.message || 'нет описания'}`);
  return j as T;
}

export function pageIdFromUrl(s: string): string | null {
  const m = s.replace(/-/g, '').match(/([0-9a-f]{32})(?:\?|$|#)/i) || s.replace(/-/g, '').match(/([0-9a-f]{32})/i);
  return m ? m[1] : null;
}

export const notionMe = (t: string) => n<{ name?: string; bot?: unknown }>(t, '/users/me');

export async function createDatabase(token: string, pageId: string): Promise<string> {
  const j = await n<{ id: string }>(token, '/databases', 'POST', {
    parent: { type: 'page_id', page_id: pageId },
    title: [{ type: 'text', text: { content: 'ELYA — компании' } }],
    properties: {
      'Название': { title: {} },
      'Когорта': { select: {} },
      'Этап': { select: { options: STAGES.map((s) => ({ name: s.label })) } },
      'Город': { rich_text: {} },
      'Телефон': { phone_number: {} },
      'Email': { email: {} },
      'Сайт': { url: {} },
      'Комментарий': { rich_text: {} },
      'ELYA ID': { rich_text: {} },
    },
  });
  return j.id;
}

type Co = { id: string; name: string; stage: string; city?: string | null; phone?: string | null; email?: string | null; website?: string | null; comment?: string | null; notion_page_id?: string | null };

function props(c: Co, cohort: string | null) {
  const rt = (s?: string | null) => ({ rich_text: s ? [{ type: 'text', text: { content: s.slice(0, 1900) } }] : [] });
  return {
    'Название': { title: [{ type: 'text', text: { content: c.name.slice(0, 200) } }] },
    'Когорта': { select: cohort ? { name: cohort.slice(0, 90).replace(/,/g, ' ') } : null },
    'Этап': { select: { name: stageLabel(c.stage) } },
    'Город': rt(c.city), 'Телефон': { phone_number: c.phone || null }, 'Email': { email: c.email || null },
    'Сайт': { url: c.website || null }, 'Комментарий': rt(c.comment), 'ELYA ID': rt(c.id),
  };
}

export async function upsertPage(token: string, dbId: string, c: Co, cohort: string | null): Promise<string> {
  if (c.notion_page_id) {
    await n(token, `/pages/${c.notion_page_id}`, 'PATCH', { properties: props(c, cohort) });
    return c.notion_page_id;
  }
  const j = await n<{ id: string }>(token, '/pages', 'POST', { parent: { database_id: dbId }, properties: props(c, cohort) });
  return j.id;
}

export type NotionEdit = { pageId: string; elyaId: string; stage: string | null; comment: string; editedAt: string };

export async function editedSince(token: string, dbId: string, sinceIso: string): Promise<NotionEdit[]> {
  const out: NotionEdit[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 5; i++) {
    const j = await n<{ results: any[]; has_more: boolean; next_cursor: string | null }>(token, `/databases/${dbId}/query`, 'POST', {
      filter: { timestamp: 'last_edited_time', last_edited_time: { after: sinceIso } }, page_size: 100, start_cursor: cursor,
    });
    for (const p of j.results) {
      const pr = p.properties || {};
      const elyaId = (pr['ELYA ID']?.rich_text || []).map((t: any) => t.plain_text).join('');
      if (!elyaId) continue;
      const stageName = pr['Этап']?.select?.name || null;
      const stage = STAGES.find((s) => s.label === stageName)?.id || null;
      out.push({ pageId: p.id, elyaId, stage, comment: (pr['Комментарий']?.rich_text || []).map((t: any) => t.plain_text).join(''), editedAt: p.last_edited_time });
    }
    if (!j.has_more || !j.next_cursor) break;
    cursor = j.next_cursor;
  }
  return out;
}
