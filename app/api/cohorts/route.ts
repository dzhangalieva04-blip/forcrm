import { body, dbErr, getCtx, getOwnerCtx, handler, ok } from '@/lib/api';
import { demoCohorts } from '@/lib/demo';
import { AppError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const GET = handler(async () => {
  const c = await getCtx();
  if (c.demo) return ok({ cohorts: demoCohorts.map((x) => ({ ...x, count: 3 })) });
  const { data, error } = await c.db.from('cohorts').select('id,name,created_at,companies(count)').order('created_at', { ascending: false });
  dbErr(error, 'Не удалось загрузить когорты');
  return ok({ cohorts: (data || []).map((x: any) => ({ id: x.id, name: x.name, created_at: x.created_at, count: x.companies?.[0]?.count ?? 0 })) });
});

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const { name } = await body<{ name: string }>(req);
  if (!name?.trim()) throw new AppError(400, { what: 'Введите название когорты', why: 'Поле пустое.', fix: 'Например: «Стоматологии Алматы · декабрь».' });
  const { data, error } = await db.from('cohorts').upsert({ name: name.trim() }, { onConflict: 'name' }).select().single();
  dbErr(error);
  return ok({ cohort: data });
});
