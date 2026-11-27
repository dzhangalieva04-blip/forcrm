// Чтение переменных окружения во время работы (а не во время сборки).
const env = process.env as Record<string, string | undefined>;

function read(name: string): string | undefined {
  const v = env[name];
  return v && v.trim() ? v.trim() : undefined;
}

export function firstOf(...names: string[]): { name: string; value: string } | null {
  for (const n of names) {
    const v = read(n);
    if (v) return { name: n, value: v };
  }
  return null;
}

export const supabaseUrl = () => read('NEXT_PUBLIC_SUPABASE_URL');
export const publishableKey = () =>
  firstOf('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY')?.value;
export const secretKey = () => firstOf('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY')?.value;
export const cronSecret = () => read('CRON_SECRET');
export const allowSignup = () => read('ALLOW_SIGNUP') === 'true';

export function encryptionKey(): Buffer | null {
  const v = read('ENCRYPTION_KEY');
  if (!v) return null;
  try {
    const b = Buffer.from(v, 'base64');
    return b.length === 32 ? b : null;
  } catch {
    return null;
  }
}

function jwtRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof p.role === 'string' ? p.role : null;
  } catch {
    return null;
  }
}

export type EnvCheck = {
  id: string;
  label: string;
  names: string[];
  found: string | null;
  ok: boolean;
  required: boolean;
  reason: string;
};

const HOW = 'Добавьте её в Vercel → ваш проект → Settings → Environment Variables, затем Deployments → ⋯ → Redeploy.';

function prefixProblem(name: string, value: string): string | null {
  if (value.startsWith(name + '=') || /^[A-Z_]{3,}=/.test(value))
    return `Значение начинается с «${value.split('=')[0]}=». В поле Value нужно вставить только значение, без имени.`;
  if (/^["'].*["']$/.test(value)) return 'Значение взято в кавычки. Уберите кавычки по краям.';
  return null;
}

export function checkEnv(): EnvCheck[] {
  const out: EnvCheck[] = [];

  const url = firstOf('NEXT_PUBLIC_SUPABASE_URL');
  {
    let ok = !!url, reason = url ? 'Найдена.' : `Не найдена. ${HOW}`;
    if (url) {
      const p = prefixProblem('NEXT_PUBLIC_SUPABASE_URL', url.value);
      if (p) { ok = false; reason = p; }
      else if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in|net)\/?$/i.test(url.value) && !/^https?:\/\//.test(url.value)) {
        ok = false; reason = 'Адрес должен начинаться с https:// (Supabase → Project Settings → API → Project URL).';
      }
    }
    out.push({ id: 'url', label: 'Адрес Supabase', names: ['NEXT_PUBLIC_SUPABASE_URL'], found: url?.name ?? null, ok, required: true, reason });
  }

  const pub = firstOf('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY');
  {
    let ok = !!pub, reason = pub ? `Найдена (${pub.name}).` : `Не найдена ни NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, ни NEXT_PUBLIC_SUPABASE_ANON_KEY. Подойдёт любая из двух. ${HOW}`;
    if (pub) {
      const p = prefixProblem(pub.name, pub.value);
      if (p) { ok = false; reason = p; }
      else if (pub.value.startsWith('sb_secret_') || jwtRole(pub.value) === 'service_role') {
        ok = false; reason = 'Сюда вставлен СЕКРЕТНЫЙ ключ. Нужен публичный: sb_publishable_… или anon.';
      }
    }
    out.push({ id: 'publishable', label: 'Публичный ключ Supabase', names: ['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'], found: pub?.name ?? null, ok, required: true, reason });
  }

  const sec = firstOf('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY');
  {
    let ok = !!sec, reason = sec ? `Найдена (${sec.name}).` : `Не найдена ни SUPABASE_SECRET_KEY, ни SUPABASE_SERVICE_ROLE_KEY. Подойдёт любая из двух. ${HOW}`;
    if (sec) {
      const p = prefixProblem(sec.name, sec.value);
      if (p) { ok = false; reason = p; }
      else if (sec.value.startsWith('sb_publishable_') || jwtRole(sec.value) === 'anon') {
        ok = false; reason = 'Сюда вставлен ПУБЛИЧНЫЙ ключ. Нужен секретный: sb_secret_… или service_role.';
      }
    }
    out.push({ id: 'secret', label: 'Секретный ключ Supabase', names: ['SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'], found: sec?.name ?? null, ok, required: true, reason });
  }

  const enc = firstOf('ENCRYPTION_KEY');
  {
    let ok = !!enc && !!encryptionKey(), reason = 'Найдена.';
    if (!enc) reason = `Не найдена. Сгенерируйте её в мастере (кнопка «Сгенерировать»). ${HOW}`;
    else if (prefixProblem('ENCRYPTION_KEY', enc.value)) reason = prefixProblem('ENCRYPTION_KEY', enc.value)!;
    else if (!encryptionKey()) reason = 'Неверный формат: нужна строка base64 ровно из 32 байт (44 символа). Сгенерируйте заново в мастере.';
    out.push({ id: 'encryption', label: 'Ключ шифрования', names: ['ENCRYPTION_KEY'], found: enc?.name ?? null, ok, required: true, reason });
  }

  const cron = firstOf('CRON_SECRET');
  {
    let ok = !!cron && cron.value.length >= 16, reason = 'Найдена.';
    if (!cron) reason = `Не найдена. Сгенерируйте её в мастере. ${HOW}`;
    else if (prefixProblem('CRON_SECRET', cron.value)) { ok = false; reason = prefixProblem('CRON_SECRET', cron.value)!; }
    else if (cron.value.length < 16) reason = 'Слишком короткая (нужно от 16 символов). Сгенерируйте заново в мастере.';
    out.push({ id: 'cron', label: 'Секрет для фоновых задач', names: ['CRON_SECRET'], found: cron?.name ?? null, ok, required: true, reason });
  }

  const signup = firstOf('ALLOW_SIGNUP');
  out.push({
    id: 'signup', label: 'Регистрация закрыта', names: ['ALLOW_SIGNUP'], found: signup?.name ?? null,
    ok: !signup || signup.value === 'false', required: false,
    reason: !signup ? 'Не задана — значит регистрация закрыта (так и нужно).' : signup.value === 'false' ? 'Регистрация закрыта.' : 'ALLOW_SIGNUP не равно false: поставьте false, чтобы никто чужой не смог зарегистрироваться.',
  });
  return out;
}

export function envReady(): boolean {
  return checkEnv().filter((c) => c.required).every((c) => c.ok);
}

export function buildInfo() {
  return {
    version: env.NEXT_PUBLIC_APP_VERSION || 'dev',
    commit: (env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || null,
    builtAt: env.NEXT_PUBLIC_BUILD_TIME || null,
  };
}
