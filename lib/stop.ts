import type { SupabaseClient } from '@supabase/supabase-js';
import { phoneDigits } from './phone';

export function stopValues(c: { phone?: string | null; whatsapp?: string | null; email?: string | null; telegram?: string | null; instagram?: string | null }) {
  const v: { value: string; kind: string }[] = [];
  if (c.phone) v.push({ value: 'p:' + phoneDigits(c.phone), kind: 'phone' });
  if (c.whatsapp) v.push({ value: 'p:' + phoneDigits(c.whatsapp), kind: 'phone' });
  if (c.email) v.push({ value: 'e:' + c.email.toLowerCase(), kind: 'email' });
  if (c.telegram) v.push({ value: 't:' + c.telegram.toLowerCase(), kind: 'telegram' });
  if (c.instagram) v.push({ value: 'i:' + c.instagram.toLowerCase(), kind: 'instagram' });
  return v;
}

// «Не писать больше» — по всем каналам сразу.
export async function stopCompany(db: SupabaseClient, companyId: string) {
  const { data: c } = await db.from('companies').select('*').eq('id', companyId).maybeSingle();
  if (!c) return false;
  await db.from('companies').update({ do_not_contact: true, stage: c.stage === 'deal' ? 'deal' : 'lost' }).eq('id', companyId);
  const vals = stopValues(c);
  if (vals.length) await db.from('stop_list').upsert(vals, { onConflict: 'value', ignoreDuplicates: true });
  await db.from('queue_items').update({ status: 'skipped', error: 'стоп-лист' }).eq('company_id', companyId).eq('status', 'pending');
  return true;
}

export async function isStopped(db: SupabaseClient, c: { do_not_contact?: boolean; phone?: string | null; whatsapp?: string | null; email?: string | null; telegram?: string | null; instagram?: string | null }) {
  if (c.do_not_contact) return true;
  const vals = stopValues(c).map((v) => v.value);
  if (!vals.length) return false;
  const { data } = await db.from('stop_list').select('value').in('value', vals).limit(1);
  return !!data?.length;
}
