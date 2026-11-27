import { getOwnerCtx, handler, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { cronSecret } from '@/lib/env';
import { setSetting } from '@/lib/settings';

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const secret = cronSecret();
  if (!secret) throw new AppError(400, { what: 'Нет CRON_SECRET', why: 'Без секрета фоновые задачи нельзя защитить.', fix: 'Добавьте CRON_SECRET в Vercel и сделайте Redeploy.' });
  const origin = new URL(req.url).origin;
  if (origin.includes('localhost')) throw new AppError(400, { what: 'Cron нельзя настроить с localhost', why: 'Supabase не достучится до вашего компьютера.', fix: 'Откройте приложение по ссылке Vercel и нажмите кнопку там.' });
  const { error } = await db.rpc('elya_setup_cron', { p_url: origin + '/api/worker', p_secret: secret });
  if (error) throw new AppError(500, { what: 'Не удалось включить Cron', why: error.message, fix: 'Выполните setup.sql ещё раз и проверьте, что в Supabase включены расширения pg_cron и pg_net (Database → Extensions).' });
  await setSetting(db, 'app_url', origin);
  return ok({ ok: true, url: origin + '/api/worker' });
});
