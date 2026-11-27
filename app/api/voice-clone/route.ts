import { getOwnerCtx, handler, ok } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { cloneVoice } from '@/lib/elevenlabs';
import { getProfile, getSecret, setSetting } from '@/lib/settings';

export const maxDuration = 60;

// Клонировать можно только голос владельца аккаунта и только с её явного согласия.
export const POST = handler(async (req: Request) => {
  const { db, user } = await getOwnerCtx();
  const fd = await req.formData();
  if (fd.get('consent') !== 'yes' || fd.get('ownVoice') !== 'yes') throw new AppError(400, { what: 'Нужно согласие', why: 'Копию голоса можно создать только с вашего разрешения и только из вашего голоса.', fix: 'Поставьте обе галочки.' });
  const files = fd.getAll('files').filter((f): f is File => f instanceof Blob && f.size > 0);
  const total = files.reduce((s, f) => s + f.size, 0);
  if (!files.length || total < 200_000) throw new AppError(400, { what: 'Записи слишком короткие', why: 'Для копии голоса нужно 1–3 минуты чистой речи.', fix: 'Прочитайте текст на экране целиком в тихой комнате.' });
  const key = await getSecret(db, 'elevenlabs');
  if (!key) throw new AppError(400, { what: 'ElevenLabs не подключён', why: 'Копию голоса делает ElevenLabs.', fix: 'Добавьте ключ в «Подключениях → Звонки».', actionHref: '/connections#calls', actionLabel: 'Подключения' });
  const p = await getProfile(db);
  let voiceId: string;
  try { voiceId = await cloneVoice(key, `ELYA — ${p.fullName}`, files); }
  catch (e) { throw new AppError(502, { what: 'ElevenLabs не создал копию голоса', why: (e as Error).message.slice(0, 250), fix: 'Instant Voice Cloning доступен на платных тарифах ElevenLabs. Проверьте тариф и попробуйте снова.' }); }
  await setSetting(db, 'profile', { ...p, aiCalls: { ...p.aiCalls, voiceId, agentId: null, consentAt: new Date().toISOString() } });
  await setSetting(db, 'voice_consent_log', { at: new Date().toISOString(), user: user.id, text: 'Это мой голос, я разрешаю создать его копию для звонков от моего имени' });
  return ok({ ok: true });
});
