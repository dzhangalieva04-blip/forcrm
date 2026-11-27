import { body, getOwnerCtx, handler, ok } from '@/lib/api';
import { vapid } from '@/lib/push';

export const GET = handler(async () => {
  const { db } = await getOwnerCtx();
  return ok({ publicKey: (await vapid(db)).publicKey });
});

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const { subscription } = await body<{ subscription: { endpoint: string } }>(req);
  await db.from('push_subs').upsert({ endpoint: subscription.endpoint, sub: subscription });
  return ok({ ok: true });
});
