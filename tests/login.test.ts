import { describe, expect, it } from 'vitest';
import { classifyLogin } from '@/lib/loginErrors';

describe('ошибки входа говорят правду', () => {
  it('база не настроена (нет функции)', () => {
    const r = classifyLogin({ envOk: true, dbError: { code: 'PGRST202', message: 'Could not find the function public.elya_owner' } });
    expect(r.kind).toBe('not_configured');
    expect(r.error!.what).toBe('База не настроена');
  });
  it('нет прав на функцию (старая ошибка 403)', () => {
    const r = classifyLogin({ envOk: true, dbError: { code: '42501', message: 'permission denied for table users', status: 403 } });
    expect(r.kind).toBe('no_permission');
  });
  it('нет пользователя', () => { expect(classifyLogin({ envOk: true, userExists: false }).kind).toBe('no_user'); });
  it('неверный пароль', () => {
    const r = classifyLogin({ envOk: true, userExists: true, authError: { message: 'Invalid login credentials', status: 400 } });
    expect(r.kind).toBe('wrong_password');
    expect(r.error!.what).toBe('Неверный пароль');
  });
  it('нет переменных окружения', () => { expect(classifyLogin({ envOk: false }).kind).toBe('not_configured'); });
  it('четыре разных сообщения, и «проверьте email и пароль» только при неверном пароле', () => {
    const cases = [
      classifyLogin({ envOk: true, dbError: { code: 'PGRST202', message: 'x' } }),
      classifyLogin({ envOk: true, dbError: { code: '42501', message: 'permission denied' } }),
      classifyLogin({ envOk: true, userExists: false }),
      classifyLogin({ envOk: true, userExists: true, authError: { message: 'Invalid login credentials' } }),
    ];
    expect(new Set(cases.map((c) => c.error!.what)).size).toBe(4);
    for (const c of cases.slice(0, 3)) expect(JSON.stringify(c.error)).not.toMatch(/Проверьте email и пароль/i);
  });
});
