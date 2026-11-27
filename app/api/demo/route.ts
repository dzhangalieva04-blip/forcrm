import { cookies } from 'next/headers';
import { body, DEMO_COOKIE, handler, ok } from '@/lib/api';

export const POST = handler(async (req: Request) => {
  const { on } = await body<{ on: boolean }>(req);
  const store = await cookies();
  if (on) store.set(DEMO_COOKIE, '1', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 3600 * 6 });
  else store.delete(DEMO_COOKIE);
  return ok({ ok: true });
});
