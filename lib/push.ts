import type { SupabaseClient } from '@supabase/supabase-js';
import webpush from 'web-push';
import { getSecret, setSecret } from './settings';

export async function vapid(db: SupabaseClient): Promise<{ publicKey: string; privateKey: string }> {
  const pub = await getSecret(db, 'vapid_public');
  const priv = await getSecret(db, 'vapid_private');
  if (pub && priv) return { publicKey: pub, privateKey: priv };
  const k = webpush.generateVAPIDKeys();
  await setSecret(db, 'vapid_public', k.publicKey);
  await setSecret(db, 'vapid_private', k.privateKey);
  return k;
}

export async function pushAll(db: SupabaseClient, payload: { title: string; body: string; url?: string }) {
  const { data } = await db.from('push_subs').select('endpoint,sub');
  if (!data?.length) return 0;
  const k = await vapid(db);
  webpush.setVapidDetails('mailto:elya@localhost', k.publicKey, k.privateKey);
  let sent = 0;
  for (const s of data) {
    try { await webpush.sendNotification(s.sub, JSON.stringify(payload)); sent++; }
    catch (e) { const code = (e as { statusCode?: number }).statusCode; if (code === 404 || code === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint); }
  }
  return sent;
}
