import nodemailer from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';

export type Gmail = { user: string; pass: string };

const transport = (g: Gmail) => nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: g.user, pass: g.pass.replace(/\s+/g, '') } });

export async function verifyGmail(g: Gmail) { await transport(g).verify(); }

export async function sendMail(g: Gmail, m: { to: string; subject: string; text: string; fromName?: string; unsubscribeUrl?: string }) {
  const text = m.unsubscribeUrl ? `${m.text}\n\n—\nЕсли не хотите получать письма: ${m.unsubscribeUrl}` : m.text;
  const info = await transport(g).sendMail({
    from: m.fromName ? `"${m.fromName.replace(/"/g, '')}" <${g.user}>` : g.user,
    to: m.to, subject: m.subject, text,
    headers: m.unsubscribeUrl ? { 'List-Unsubscribe': `<${m.unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined,
  });
  return info.messageId as string;
}

export type InMail = { uid: number; messageId: string; from: string; fromName: string; subject: string; text: string; date: string };

export async function fetchInbox(g: Gmail, sinceUid: number, max = 30): Promise<{ mails: InMail[]; lastUid: number }> {
  const client = new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user: g.user, pass: g.pass.replace(/\s+/g, '') }, logger: false });
  await client.connect();
  const mails: InMail[] = [];
  let lastUid = sinceUid;
  const lock = await client.getMailboxLock('INBOX');
  try {
    const range = sinceUid > 0 ? `${sinceUid + 1}:*` : '1:*';
    const uids = ((await client.search({ uid: range }, { uid: true })) || []) as number[];
    const pick = (sinceUid > 0 ? uids : uids.slice(-max)).filter((u) => u > sinceUid).slice(-max);
    for (const uid of pick) {
      const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
      if (!msg || !msg.source) continue;
      const parsed = await simpleParser(msg.source as Buffer);
      const from = parsed.from?.value?.[0];
      mails.push({ uid, messageId: parsed.messageId || `uid-${uid}`, from: (from?.address || '').toLowerCase(), fromName: from?.name || '', subject: parsed.subject || '', text: (parsed.text || '').slice(0, 4000), date: (parsed.date || new Date()).toISOString() });
      lastUid = Math.max(lastUid, uid);
    }
    if (!pick.length && uids.length) lastUid = Math.max(lastUid, uids[uids.length - 1]);
  } finally { lock.release(); await client.logout().catch(() => undefined); }
  return { mails, lastUid };
}

// Отрезаем цитату прошлого письма, чтобы в «Входящих» был только ответ.
export function stripQuoted(text: string): string {
  const lines = text.split(/\r?\n/);
  const cut = lines.findIndex((l) => /^>/.test(l) || /^(On|В|Пн|Вт|Ср|Чт|Пт|Сб|Вс).{5,120}(wrote|написал|пишет)/i.test(l) || /^-{2,}\s*Original Message/i.test(l));
  return (cut > 0 ? lines.slice(0, cut) : lines).join('\n').trim();
}
