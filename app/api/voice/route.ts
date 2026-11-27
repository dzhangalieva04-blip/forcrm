import { randomUUID } from 'crypto';
import { dbErr, getCtx, getOwnerCtx, handler, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const GET = handler(async () => {
  const c = await getCtx();
  if (c.demo) return ok({ notes: [] });
  const { data, error } = await c.db.from('voice_notes').select('*').order('created_at', { ascending: false });
  dbErr(error);
  const notes = await Promise.all((data || []).map(async (n: any) => {
    const { data: s } = await c.db.storage.from('voice').createSignedUrl(n.path, 3600, { download: `${n.name}.${n.mime.includes('mp4') ? 'm4a' : 'webm'}` });
    return { ...n, url: s?.signedUrl || null };
  }));
  return ok({ notes });
});

export const POST = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const fd = await req.formData();
  const file = fd.get('file');
  if (!(file instanceof Blob) || file.size === 0) throw new AppError(400, { what: 'Нет записи', why: 'Файл пустой.', fix: 'Запишите голосовое ещё раз.' });
  if (file.size > 3_000_000) throw new AppError(400, { what: 'Запись слишком большая', why: 'Голосовое должно быть до 60 секунд.', fix: 'Запишите покороче.' });
  const mime = file.type || 'audio/webm';
  const path = `${randomUUID()}.${mime.includes('mp4') ? 'm4a' : 'webm'}`;
  const { error: upErr } = await db.storage.from('voice').upload(path, file, { contentType: mime });
  if (upErr) throw new AppError(500, { what: 'Не удалось сохранить запись', why: upErr.message, fix: 'Проверьте, что setup.sql создал хранилище «voice», и попробуйте снова.' });
  const { data, error } = await db.from('voice_notes').insert({ name: String(fd.get('name') || 'Голосовое'), cohort_id: fd.get('cohort_id') || null, path, mime, duration_sec: Number(fd.get('duration') || 0) || null }).select().single();
  dbErr(error);
  return ok({ note: data });
});

export const DELETE = handler(async (req: Request) => {
  const { db } = await getOwnerCtx();
  const id = new URL(req.url).searchParams.get('id');
  const { data: n } = await db.from('voice_notes').select('path').eq('id', id).maybeSingle();
  if (n) { await db.storage.from('voice').remove([n.path]); await db.from('voice_notes').delete().eq('id', id); }
  return ok({ ok: true });
});
