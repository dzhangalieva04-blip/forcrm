import { timingSafeEqual } from 'crypto';
import { encryptionKey } from '@/lib/env';
import { hmacToken } from '@/lib/crypto';
import { adminClient } from '@/lib/supabase';
import { stopCompany } from '@/lib/stop';

const page = (title: string, text: string, form = '') => new Response(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:system-ui,sans-serif;background:#140a16;color:#fbeaf3;display:grid;place-items:center;min-height:100vh;margin:0}main{max-width:420px;padding:32px;border-radius:20px;background:#22122a;text-align:center}button{background:#ff4fae;color:#1a0010;border:0;border-radius:999px;padding:12px 22px;font-weight:700;font-size:16px;cursor:pointer}</style></head><body><main><h1>${title}</h1><p>${text}</p>${form}</main></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });

function verify(token: string): string | null {
  const [id, sig] = token.split('.');
  const k = encryptionKey();
  if (!id || !sig || !k) return null;
  const exp = Buffer.from(hmacToken(id, k)), got = Buffer.from(sig);
  return exp.length === got.length && timingSafeEqual(exp, got) ? id : null;
}

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!verify(token)) return page('Ссылка недействительна', 'Возможно, она устарела.');
  return page('Отписаться от писем?', 'Нажмите кнопку — и мы больше не будем вам писать.', `<form method="post"><button type="submit">Отписаться</button></form>`);
}

export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const id = verify(token);
  if (!id) return page('Ссылка недействительна', 'Возможно, она устарела.');
  await stopCompany(adminClient(), id);
  return page('Готово', 'Вы отписаны. Больше писем не будет. Извините за беспокойство.');
}
