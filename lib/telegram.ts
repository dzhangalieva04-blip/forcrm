const api = (token: string, method: string) => `https://api.telegram.org/bot${token}/${method}`;

async function call<T>(token: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(api(token, method), { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!j.ok) throw new Error(`Telegram ${res.status}: ${j.description || 'нет описания'}`);
  return j.result as T;
}

export const getMe = (token: string) => call<{ username: string; first_name: string }>(token, 'getMe');
export const sendMessage = (token: string, chatId: number | string, text: string) => call(token, 'sendMessage', { chat_id: chatId, text });
export const deleteWebhook = (token: string) => call(token, 'deleteWebhook', { drop_pending_updates: false });

export type TgUpdate = { update_id: number; message?: TgMessage };
type TgUser = { id: number; username?: string; first_name?: string; last_name?: string };
type TgMessage = {
  message_id: number; date: number; chat: { id: number }; from?: TgUser; text?: string; caption?: string;
  forward_origin?: { type: string; sender_user?: TgUser; sender_user_name?: string; chat?: { title?: string; username?: string } };
  forward_from?: TgUser; forward_sender_name?: string;
};

export const getUpdates = (token: string, offset: number) => call<TgUpdate[]>(token, 'getUpdates', { offset, timeout: 0, limit: 50, allowed_updates: ['message'] });

export type ParsedTg = { updateId: number; chatId: number; fromId?: number; isStart: boolean; isForward: boolean; username?: string; displayName: string; text: string; date: string };

export function parseUpdate(u: TgUpdate): ParsedTg | null {
  const m = u.message;
  if (!m) return null;
  const text = (m.text || m.caption || '').trim();
  const fo = m.forward_origin;
  const fwdUser = fo?.sender_user || m.forward_from;
  const isForward = !!(fo || m.forward_from || m.forward_sender_name);
  const who = isForward ? fwdUser : m.from;
  const displayName = isForward
    ? [fwdUser?.first_name, fwdUser?.last_name].filter(Boolean).join(' ') || fo?.sender_user_name || m.forward_sender_name || fo?.chat?.title || 'Пересланное сообщение'
    : [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || 'Без имени';
  return {
    updateId: u.update_id, chatId: m.chat.id, fromId: m.from?.id, isStart: /^\/start\b/.test(text), isForward,
    username: who?.username || fo?.chat?.username, displayName, text, date: new Date(m.date * 1000).toISOString(),
  };
}
