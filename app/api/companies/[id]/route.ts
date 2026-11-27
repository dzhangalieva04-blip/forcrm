import { dbErr, getCtx, handler, ok } from '@/lib/api';
import { demoCompanies, demoInbox } from '@/lib/demo';
import { AppError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const c = await getCtx();
  if (c.demo) {
    const company = demoCompanies.find((x) => x.id === id) || demoCompanies[0];
    return ok({ company, messages: demoInbox.filter((m) => m.company.id === company.id), calls: [], tasks: [], queue: [] });
  }
  const db = c.db;
  const { data: company, error } = await db.from('companies').select('*, cohort:cohorts(id,name)').eq('id', id).maybeSingle();
  dbErr(error);
  if (!company) throw new AppError(404, { what: 'Компания не найдена', why: 'Возможно, её удалили.', fix: 'Вернитесь к списку контактов.', actionHref: '/contacts', actionLabel: 'Контакты' });
  const [m, calls, tasks, queue] = await Promise.all([
    db.from('messages').select('*').eq('company_id', id).order('created_at', { ascending: false }).limit(100),
    db.from('calls').select('*').eq('company_id', id).order('created_at', { ascending: false }).limit(50),
    db.from('tasks').select('*').eq('company_id', id).order('due_at').limit(50),
    db.from('queue_items').select('*').eq('company_id', id).order('scheduled_for').limit(50),
  ]);
  return ok({ company, messages: m.data || [], calls: calls.data || [], tasks: tasks.data || [], queue: queue.data || [] });
});
