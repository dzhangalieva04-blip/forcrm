import { body, handler, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { cronSecret, envReady } from '@/lib/env';
import { adminClient } from '@/lib/supabase';

// Первый (и единственный) аккаунт. Работает, только пока в базе нет ни одного пользователя,
// и только с «кодом настройки» = значением CRON_SECRET из Vercel (его знает только владелец).
export const POST = handler(async (req: Request) => {
  if (!envReady()) throw new AppError(503, { what: 'Сначала добавьте переменные окружения', why: 'Без них нельзя подключиться к базе.', fix: 'Пройдите шаг «Supabase» в мастере.' });
  const { email = '', password = '', setupCode = '' } = await body<{ email: string; password: string; setupCode: string }>(req);
  if (setupCode.trim() !== cronSecret()) throw new AppError(403, { what: 'Код настройки не совпадает', why: 'Нужно вставить значение переменной CRON_SECRET из Vercel.', fix: 'Скопируйте значение CRON_SECRET (без «CRON_SECRET=») и вставьте ещё раз.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new AppError(400, { what: 'Неверный email', why: 'Адрес выглядит неправильно.', fix: 'Проверьте адрес.' });
  if (password.length < 8) throw new AppError(400, { what: 'Пароль слишком короткий', why: 'Нужно минимум 8 символов.', fix: 'Придумайте пароль подлиннее.' });
  const db = adminClient();
  const cnt = await db.rpc('elya_user_count');
  if (cnt.error) throw new AppError(500, { what: 'База не настроена', why: cnt.error.message, fix: 'Выполните setup.sql (шаг «База»).' });
  if ((cnt.data as number) > 0) throw new AppError(409, { what: 'Аккаунт уже создан', why: 'ELYA — для одного пользователя, и он уже есть.', fix: 'Просто войдите. Забыли пароль — Supabase → Authentication → Users → ⋯ → Reset password.', actionLabel: 'Войти', actionHref: '/login' });
  const { error } = await db.auth.admin.createUser({ email: email.trim(), password, email_confirm: true });
  if (error) throw new AppError(400, { what: 'Не удалось создать аккаунт', why: error.message, fix: 'Попробуйте другой пароль или проверьте email.' });
  return ok({ ok: true });
});
