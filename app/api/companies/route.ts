import type { SupabaseClient } from '@supabase/supabase-js';
import { body, dbErr, getCtx, getOwnerCtx, handler, ok } from '@/lib/api';
import { demoCompanies } from '@/lib/demo';
import { AppError } from '@/lib/errors';
import { cleanCompany, planImport, type CompanyInput } from '@/lib/csv';
import { isStage } from '@/lib/stages';
import { stopCompany } from '@/lib/stop';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request) => {
  const c = await getCtx();
  const u = new URL(req.url);
  const cohort = u.searchParams.get('cohort'), stage = u.searchParams.get('stage'), q = u.searchParams.get('q');
  if (c.demo) return ok({ companies: demoCompanies.filter((x) => (!cohort || x.cohort_id === cohort) && (!stage || x.stage === stage)) });
  let query = c.db.from('companies').select('*').order('updated_at', { ascending: false }).limit(Number(u.searchParams.get('limit') || 500));
  if (cohort) query = query.eq('cohort_id', cohort);
  if (stage) query = query.eq('stage', stage);
  if (q) query = query.or(`name.ilike.%${q.replace(/[%,()]/g, ' ')}%,phone.ilike.%${q.replace(/[%,()]/g, ' ')}%,email.ilike.%${q.replace(/[%,()]/g, ' ')}%`);
  const { data, error } = await query;
  dbErr(error, 'Не удалось загрузить компании');
  return ok({ companies: data || [] });
});

async function resolveCohort(db: SupabaseClient, cohortId?: string, newName?: string): Promise<string> {
  if (cohortId) return cohortId;
  if (!newName?.trim()) throw new AppError(400, { what: 'Выберите или создайте когорту', why: 'Каждая компания попадает в когорту — так проще делать рассылки.', fix: 'Выберите когорту из списка или введите название новой.' });
  const { data, error } = await db.from('cohorts').upsert({ name: newName.trim() }, { onConflict: 'name' }).select('id').single();
  dbErr(error);
  return data!.id;
}

async function insertCompanies(db: SupabaseClient, items: CompanyInput[], cohortId: string, source: string, extra: Record<string, unknown>[] = []) {
  const { data: existing } = await db.from('companies').select('phone,whatsapp,email,website').limit(20000);
  const { toInsert, report } = planImport(items, existing || []);
  const rows = toInsert.map((x, i) => ({ ...x, cohort_id: cohortId, source, ...(extra[items.indexOf(x)] || {}) }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from('companies').insert(rows.slice(i, i + 500));
    dbErr(error, 'Не удалось добавить компании');
  }
  const { data: ins } = await db.from('companies').select('id,website').eq('cohort_id', cohortId).order('created_at', { ascending: false }).limit(rows.length || 1);
  return { report, inserted: ins || [] };
}

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const b = await body<any>(req);
  switch (b.action) {
    case 'import': {
      const cohortId = await resolveCohort(db, b.cohort_id, b.new_cohort);
      const items: CompanyInput[] = (b.items || []).map((x: CompanyInput) => cleanCompany(x));
      const { report } = await insertCompanies(db, items, cohortId, 'import');
      const { data: cohort } = await db.from('cohorts').select('id,name').eq('id', cohortId).single();
      return ok({ report, cohort });
    }
    case 'bulk': {
      const cohortId = await resolveCohort(db, b.cohort_id, b.new_cohort);
      const places = (b.places || []) as any[];
      const items: CompanyInput[] = places.map((p) => cleanCompany({ name: p.name, city: p.city || b.city, district: p.district, address: p.address, website: p.website, phone: p.phone, email: p.email, whatsapp: p.whatsapp, telegram: p.telegram, instagram: p.instagram, category: b.category }));
      const extra = places.map((p) => ({ osm_id: p.osm_id || null, sources: Object.fromEntries(['phone', 'website', 'email'].filter((k) => p[k]).map((k) => [k, p.source || 'OpenStreetMap'])) }));
      const { report, inserted } = await insertCompanies(db, items, cohortId, b.source || 'osm', extra);
      return ok({ report, cohort_id: cohortId, ids: inserted.filter((x: any) => x.website).map((x: any) => x.id) });
    }
    case 'update': {
      const allowed = ['name', 'city', 'district', 'address', 'website', 'phone', 'whatsapp', 'email', 'telegram', 'instagram', 'linkedin', 'tiktok', 'contact_name', 'comment', 'category', 'cohort_id'];
      const patch = cleanCompany(Object.fromEntries(Object.entries(b.patch || {}).filter(([k]) => allowed.includes(k))) as CompanyInput);
      const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => k in (b.patch || {})).map(([k, v]) => [k, v ?? null]));
      const { error } = await db.from('companies').update(clean).eq('id', b.id);
      dbErr(error);
      return ok({ ok: true });
    }
    case 'stage': {
      if (!isStage(b.stage)) throw new AppError(400, { what: 'Неизвестный этап', why: String(b.stage), fix: 'Обновите страницу.' });
      const { error } = await db.from('companies').update({ stage: b.stage }).eq('id', b.id);
      dbErr(error);
      return ok({ ok: true });
    }
    case 'stop': await stopCompany(db, b.id); return ok({ ok: true });
    case 'delete': { const { error } = await db.from('companies').delete().eq('id', b.id); dbErr(error); return ok({ ok: true }); }
    default: throw new AppError(400, { what: 'Неизвестное действие', why: String(b.action), fix: 'Обновите страницу.' });
  }
});
