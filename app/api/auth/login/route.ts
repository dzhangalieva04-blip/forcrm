import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { body, DEMO_COOKIE, fail } from '@/lib/api';
import { envReady } from '@/lib/env';
import { adminClient, authClient } from '@/lib/supabase';
import { classifyLogin } from '@/lib/loginErrors';

export async function POST(req: Request) {
  try {
    const { email = '', password = '' } = await body<{ email: string; password: string }>(req);
    const respond = (e: ReturnType<typeof classifyLogin>) => NextResponse.json({ kind: e.kind, error: e.error }, { status: e.kind === 'wrong_password' || e.kind === 'no_user' ? 401 : 503 });
    if (!envReady()) return respond(classifyLogin({ envOk: false }));
    if (!email.trim() || !password) return NextResponse.json({ error: { what: 'Введите email и пароль', why: 'Одно из полей пустое.', fix: 'Заполните оба поля.' } }, { status: 400 });

    // 1) Функция владельца доступна обычной (публичной) роли? Так мы ловим «нет прав» отдельно от пароля.
    const sb = await authClient();
    const ownerRes = await sb.rpc('elya_owner');
    if (ownerRes.error) return respond(classifyLogin({ envOk: true, dbError: { code: ownerRes.error.code, message: ownerRes.error.message, status: (ownerRes as { status?: number }).status } }));

    // 2) Есть ли такой пользователь?
    const admin = adminClient();
    const ex = await admin.rpc('elya_user_exists', { p_email: email.trim() });
    if (ex.error) return respond(classifyLogin({ envOk: true, dbError: { code: ex.error.code, message: ex.error.message } }));
    if (ex.data === false) return respond(classifyLogin({ envOk: true, userExists: false }));

    // 3) Пароль.
    const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return respond(classifyLogin({ envOk: true, userExists: true, authError: { message: error.message, status: error.status, code: (error as { code?: string }).code } }));
    if (ownerRes.data && data.user && ownerRes.data !== data.user.id) {
      await sb.auth.signOut();
      return NextResponse.json({ error: { what: 'Это не аккаунт владельца', why: 'ELYA рассчитана на одного пользователя — первого созданного.', fix: 'Войдите под аккаунтом владельца.' } }, { status: 403 });
    }
    (await cookies()).delete(DEMO_COOKIE);
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e); }
}
