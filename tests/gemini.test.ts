import { describe, expect, it, vi } from 'vitest';
import { checkKeyFormat, generate, GeminiError, KEY_RE, listModels, pickDefaultModel } from '@/lib/gemini';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('Gemini', () => {
  it('принимает ключи нового формата AQ. с точками', () => {
    expect(KEY_RE.test('AQ.Ab8RN6LdJxQ.k2_ZpE-9sTqW1vYc')).toBe(true);
    expect(checkKeyFormat('AQ.Ab8RN6LdJxQ.k2_ZpE-9sTqW1vYc')).toBeNull();
    expect(checkKeyFormat('AIzaSyD-1234567890abcdefghijklmno')).toBeNull();
    expect(checkKeyFormat('ключ с пробелом')).not.toBeNull();
    expect(checkKeyFormat('GEMINI_API_KEY=AQ.abc.defghijklmnop')).toMatch(/без/);
  });
  it('список моделей — только с generateContent', async () => {
    const f = vi.fn(async () => json(200, { models: [
      { name: 'models/gemini-2.5-flash-lite', displayName: 'Flash-Lite', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/text-embedding-004', displayName: 'Emb', supportedGenerationMethods: ['embedContent'] },
    ] }));
    const m = await listModels('AQ.key.abcdefghijklmn', f as any);
    expect(m.map((x) => x.id)).toEqual(['gemini-2.5-flash-lite']);
    expect((f.mock.calls[0] as any)[1].headers['x-goog-api-key']).toBe('AQ.key.abcdefghijklmn');
  });
  it('по умолчанию — самая лёгкая стабильная flash-lite', () => {
    const ids = ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3.0-flash-lite-preview'].map((id) => ({ id, displayName: id }));
    expect(pickDefaultModel(ids)).toBe('gemini-2.5-flash-lite');
    expect(pickDefaultModel([{ id: 'gemini-2.5-flash', displayName: '' }, { id: 'gemini-2.5-pro', displayName: '' }])).toBe('gemini-2.5-flash');
    expect(pickDefaultModel([])).toBeNull();
  });
  it('при 5xx — один повтор через 1,5 с, затем код и текст Google', async () => {
    const f = vi.fn(async () => json(503, { error: { code: 503, message: 'The model is overloaded.', status: 'UNAVAILABLE' } }));
    const sleep = vi.fn(async () => undefined);
    const err = await generate({ key: 'AQ.k.abcdefghijklmnop', model: 'm', prompt: 'p', fetchImpl: f as any, sleep }).catch((e) => e);
    expect(err).toBeInstanceOf(GeminiError);
    expect(err.message).toBe('Gemini 503: The model is overloaded.');
    expect(f).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(1500);
  });
  it('повтор после 5xx может спасти запрос', async () => {
    let n = 0;
    const f = vi.fn(async () => (n++ === 0 ? json(500, { error: { message: 'x' } }) : json(200, { candidates: [{ content: { parts: [{ text: 'привет' }] } }] })));
    expect(await generate({ key: 'k'.repeat(20), model: 'm', prompt: 'p', fetchImpl: f as any, sleep: async () => undefined })).toBe('привет');
  });
  it('4xx без повтора', async () => {
    const f = vi.fn(async () => json(400, { error: { code: 400, message: 'API key not valid.' } }));
    const err = await generate({ key: 'k'.repeat(20), model: 'm', prompt: 'p', fetchImpl: f as any, sleep: async () => undefined }).catch((e) => e);
    expect(f).toHaveBeenCalledTimes(1);
    expect(err.message).toBe('Gemini 400: API key not valid.');
  });
});
