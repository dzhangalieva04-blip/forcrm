import { describe, expect, it } from 'vitest';
import { decrypt, encrypt, last4, masked, redact } from '@/lib/crypto';

describe('шифрование ключей', () => {
  const key = Buffer.alloc(32, 1);
  it('AES-GCM туда-обратно', () => {
    const c = encrypt('AQ.Ab8RN6.secret-key', key);
    expect(c.startsWith('v1:')).toBe(true);
    expect(c).not.toContain('secret');
    expect(decrypt(c, key)).toBe('AQ.Ab8RN6.secret-key');
  });
  it('чужой ключ не расшифрует', () => { expect(() => decrypt(encrypt('x', key), Buffer.alloc(32, 2))).toThrow(); });
  it('показывает только последние 4 символа', () => { expect(last4('abcdefgh')).toBe('efgh'); expect(masked('efgh')).toBe('••••efgh'); });
  it('секреты не попадают в логи', () => {
    const s = redact('key AQ.Ab8RN6LdJx.zzzzzzzzzz and AIzaSyD-aaaaaaaaaaaaaaaaaaaaaaaaaaa and Bearer abcdefghijk and sb_secret_123abc');
    expect(s).not.toMatch(/AQ\.Ab8|AIzaSy|abcdefghijk|sb_secret_123/);
  });
});
