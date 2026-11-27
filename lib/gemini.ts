export const KEY_RE = /^[A-Za-z0-9._-]{16,256}$/;
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export function checkKeyFormat(key: string): string | null {
  const k = key.trim();
  if (!k) return 'Вставьте ключ.';
  if (/^GEMINI_API_KEY=/i.test(k)) return 'Вставьте только сам ключ, без «GEMINI_API_KEY=».';
  if (!KEY_RE.test(k)) return 'Ключ содержит лишние символы (пробелы, кавычки, переносы строк). Скопируйте его заново в Google AI Studio.';
  return null;
}

export type GModel = { id: string; displayName: string };

export class GeminiError extends Error {
  status: number; googleStatus?: string; googleMessage: string;
  constructor(status: number, googleMessage: string, googleStatus?: string) {
    super(`Gemini ${status}: ${googleMessage}`);
    this.status = status; this.googleMessage = googleMessage; this.googleStatus = googleStatus;
  }
}

type FetchLike = typeof fetch;
const sleepDefault = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function asError(res: Response): Promise<GeminiError> {
  let msg = res.statusText || 'нет описания', st: string | undefined;
  try {
    const j = await res.json();
    if (j?.error?.message) msg = j.error.message;
    st = j?.error?.status;
  } catch { /* тело не JSON */ }
  return new GeminiError(res.status, msg, st);
}

// Один автоматический повтор через 1,5 с при ответе 5xx.
async function withRetry(doFetch: () => Promise<Response>, sleep = sleepDefault): Promise<Response> {
  let res = await doFetch();
  if (res.status >= 500) { await sleep(1500); res = await doFetch(); }
  if (!res.ok) throw await asError(res);
  return res;
}

export async function listModels(key: string, f: FetchLike = fetch, sleep = sleepDefault): Promise<GModel[]> {
  const out: GModel[] = [];
  let token = '';
  for (let i = 0; i < 5; i++) {
    const url = `${BASE}/models?pageSize=1000${token ? '&pageToken=' + encodeURIComponent(token) : ''}`;
    const res = await withRetry(() => f(url, { headers: { 'x-goog-api-key': key.trim() } }), sleep);
    const j = await res.json();
    for (const m of j.models || []) {
      if ((m.supportedGenerationMethods || []).includes('generateContent'))
        out.push({ id: String(m.name).replace(/^models\//, ''), displayName: m.displayName || m.name });
    }
    token = j.nextPageToken || '';
    if (!token) break;
  }
  return out;
}

function versionOf(id: string): number {
  const m = id.match(/gemini-(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

// Самая лёгкая flash-lite из списка (стабильные важнее preview/exp, свежие важнее старых).
export function pickDefaultModel(models: GModel[]): string | null {
  if (!models.length) return null;
  const ids = models.map((m) => m.id).filter((id) => !/(embedding|aqa|imagen|veo|tts|image|audio|live|learnlm|gemma)/i.test(id));
  const unstable = (id: string) => /(preview|exp|experimental)/i.test(id);
  const rank = (arr: string[]) => [...arr].sort((a, b) => (Number(unstable(a)) - Number(unstable(b))) || (versionOf(b) - versionOf(a)) || a.length - b.length);
  const lite = ids.filter((id) => /flash-lite/i.test(id));
  if (lite.length) return rank(lite)[0];
  const flash = ids.filter((id) => /flash/i.test(id));
  if (flash.length) return rank(flash)[0];
  return rank(ids)[0] || models[0].id;
}

export async function generate(opts: { key: string; model: string; prompt: string; json?: boolean; system?: string; fetchImpl?: FetchLike; sleep?: (ms: number) => Promise<void> }): Promise<string> {
  const f = opts.fetchImpl || fetch;
  const url = `${BASE}/models/${encodeURIComponent(opts.model)}:generateContent`;
  const payload: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
    generationConfig: { temperature: 0.7, ...(opts.json ? { responseMimeType: 'application/json' } : {}) },
  };
  if (opts.system) payload.systemInstruction = { parts: [{ text: opts.system }] };
  const res = await withRetry(() => f(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.key.trim() }, body: JSON.stringify(payload) }), opts.sleep);
  const j = await res.json();
  const text = (j.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || '').join('');
  if (!text) {
    const reason = j.promptFeedback?.blockReason || j.candidates?.[0]?.finishReason || 'пустой ответ';
    throw new GeminiError(200, `модель не вернула текст (${reason})`);
  }
  return text;
}

export function parseJsonLoose<T>(text: string): T {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(t) as T;
}

export function geminiHuman(e: GeminiError) {
  const m = e.googleMessage.toLowerCase();
  let fix = 'Попробуйте ещё раз через минуту.';
  if (e.status === 400 && (m.includes('api key') || e.googleStatus === 'INVALID_ARGUMENT')) fix = 'Ключ не принят Google. Создайте новый ключ в Google AI Studio и вставьте его в «Подключения».';
  else if (e.status === 403) fix = 'У ключа нет доступа к Gemini API. В Google AI Studio проверьте, что ключ создан для Gemini API и проект не заблокирован.';
  else if (e.status === 404) fix = 'Эта модель недоступна для вашего ключа. Выберите другую модель в «Подключениях» → Gemini.';
  else if (e.status === 429) fix = 'Google ограничил частоту запросов на бесплатном плане. Подождите минуту, а если сообщение о дневной квоте — до завтра.';
  else if (e.status >= 500) fix = 'Сервер Google перегружен (уже был один автоматический повтор). Подождите пару минут или выберите другую модель.';
  return { code: 'gemini_' + e.status, what: e.message, why: 'Так ответил сервер Google.', fix, actionLabel: 'Подключения → Gemini', actionHref: '/connections#gemini' };
}
