import type { HumanError } from './errors';

export type LoginProbe = {
  envOk: boolean;
  dbError?: { code?: string; message?: string; status?: number } | null;
  userExists?: boolean | null;
  authError?: { message?: string; status?: number; code?: string } | null;
};

export type LoginKind = 'ok' | 'not_configured' | 'no_permission' | 'no_user' | 'wrong_password' | 'unknown';

// Четыре разных ситуации — четыре разных сообщения. «Проверьте email и пароль»
// показываем ТОЛЬКО когда пароль действительно неверный.
export function classifyLogin(p: LoginProbe): { kind: LoginKind; error?: HumanError } {
  if (!p.envOk)
    return { kind: 'not_configured', error: {
      code: 'not_configured', what: 'База ещё не настроена',
      why: 'В Vercel не хватает переменных окружения для подключения к Supabase.',
      fix: 'Откройте мастер настройки — он покажет, какой переменной не хватает.',
      actionLabel: 'Открыть мастер', actionHref: '/setup' } };

  const e = p.dbError;
  if (e) {
    const msg = (e.message || '').toLowerCase();
    if (e.code === '42501' || msg.includes('permission denied') || e.status === 403)
      return { kind: 'no_permission', error: {
        code: 'no_permission', what: 'У приложения нет прав на служебную функцию базы',
        why: 'Функция проверки владельца создана без нужных прав (так было в прошлой версии).',
        fix: 'Выполните файл setup.sql ещё раз целиком (Supabase → SQL Editor → Run). Он безопасен при повторном запуске.',
        actionLabel: 'Открыть мастер', actionHref: '/setup', details: e.message } };
    if (e.code === 'PGRST202' || e.code === '42883' || e.code === '42P01' || e.code === 'PGRST205' || msg.includes('could not find the function') || msg.includes('does not exist'))
      return { kind: 'not_configured', error: {
        code: 'db_missing', what: 'База не настроена',
        why: 'В Supabase ещё не созданы таблицы и функции ELYA.',
        fix: 'Выполните файл setup.sql: Supabase → SQL Editor → New query → вставьте файл → Run.',
        actionLabel: 'Открыть мастер', actionHref: '/setup', details: e.message } };
    if (msg.includes('invalid api key') || e.status === 401)
      return { kind: 'not_configured', error: {
        code: 'bad_key', what: 'Ключ Supabase не подходит',
        why: 'Supabase отклонил секретный ключ из настроек Vercel.',
        fix: 'Скопируйте ключ заново: Supabase → Project Settings → API Keys, вставьте в Vercel и сделайте Redeploy.',
        actionLabel: 'Открыть мастер', actionHref: '/setup', details: e.message } };
    return { kind: 'unknown', error: {
      code: 'db_error', what: 'База не ответила',
      why: e.message || 'Неизвестная ошибка базы.',
      fix: 'Проверьте, что проект Supabase не на паузе (Supabase → проект → Restore), и попробуйте ещё раз.',
      actionLabel: 'Проверить в мастере', actionHref: '/setup' } };
  }

  if (p.userExists === false)
    return { kind: 'no_user', error: {
      code: 'no_user', what: 'Пользователя с таким email нет',
      why: 'В базе нет аккаунта с этим адресом.',
      fix: 'Проверьте адрес. Если это первый запуск — создайте аккаунт в мастере (шаг «Аккаунт»).',
      actionLabel: 'Создать аккаунт', actionHref: '/setup#account' } };

  if (p.authError) {
    const m = (p.authError.message || '').toLowerCase();
    if (m.includes('email not confirmed'))
      return { kind: 'unknown', error: {
        code: 'not_confirmed', what: 'Email не подтверждён',
        why: 'Supabase требует подтвердить адрес.',
        fix: 'Supabase → Authentication → Users → ваш пользователь → Confirm email. Или создайте аккаунт заново в мастере — там подтверждение не нужно.' } };
    if (m.includes('invalid login credentials') || p.authError.code === 'invalid_credentials' || p.authError.status === 400)
      return { kind: 'wrong_password', error: {
        code: 'wrong_password', what: 'Неверный пароль',
        why: 'Пользователь найден, но пароль не совпадает.',
        fix: 'Проверьте email и пароль (раскладку и Caps Lock). Забыли пароль — смените его в Supabase → Authentication → Users → ⋯ → Reset password.' } };
    return { kind: 'unknown', error: {
      code: 'auth_error', what: 'Supabase не пустил',
      why: p.authError.message || 'Неизвестная ошибка входа.',
      fix: 'Попробуйте ещё раз через минуту. Если повторяется — откройте мастер и нажмите «Проверить» у шага «Supabase».',
      actionLabel: 'Открыть мастер', actionHref: '/setup' } };
  }
  return { kind: 'ok' };
}
