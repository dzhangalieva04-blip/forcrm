import { body, getOwnerCtx, handler, ok } from '@/lib/api';

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const b = await body<any>(req);
  if (b.action === 'done') await db.from('tasks').update({ done: true }).eq('id', b.id);
  if (b.action === 'add') await db.from('tasks').insert({ company_id: b.company_id || null, title: b.title, due_at: b.due_at || new Date().toISOString() });
  return ok({ ok: true });
});
