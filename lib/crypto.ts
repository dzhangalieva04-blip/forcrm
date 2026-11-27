import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'crypto';

// AES-256-GCM. Формат: "v1:" + base64(iv[12] | tag[16] | шифротекст)
export function encrypt(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return 'v1:' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}

export function decrypt(payload: string, key: Buffer): string {
  if (!payload.startsWith('v1:')) throw new Error('Неизвестный формат шифра');
  const raw = Buffer.from(payload.slice(3), 'base64');
  const iv = raw.subarray(0, 12), tag = raw.subarray(12, 28), ct = raw.subarray(28);
  const d = createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
}

export const last4 = (s: string) => (s.length <= 4 ? '' : s.slice(-4));
export const masked = (l4: string | null | undefined) => (l4 ? '••••' + l4 : '••••');

export function hmacToken(data: string, key: Buffer): string {
  return createHmac('sha256', key).update(data).digest('base64url').slice(0, 22);
}

// Убираем из текста всё, похожее на ключи, прежде чем что-то логировать.
export function redact(s: string): string {
  return String(s)
    .replace(/(AIza[0-9A-Za-z_-]{20,})/g, '[скрыто]')
    .replace(/\bAQ\.[A-Za-z0-9._-]{10,}/g, '[скрыто]')
    .replace(/\bsb_(secret|publishable)_[A-Za-z0-9_-]+/g, '[скрыто]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, '[скрыто]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]{8,}/gi, '$1[скрыто]')
    .replace(/(key=)[A-Za-z0-9._-]{8,}/gi, '$1[скрыто]')
    .replace(/\b(sk|xi|ntn|secret)_[A-Za-z0-9]{12,}/g, '[скрыто]');
}

export function safeLog(...args: unknown[]) {
  console.error(...args.map((a) => redact(a instanceof Error ? a.message : typeof a === 'string' ? a : JSON.stringify(a))));
}
