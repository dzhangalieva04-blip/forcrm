import { NextResponse } from 'next/server';
import { cronSecret } from '@/lib/env';
import { adminClient } from '@/lib/supabase';
import { runWorker } from '@/lib/worker';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const secret = cronSecret();
  const auth = req.headers.get('authorization') || '';
  if (!secret || auth !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    const res = await runWorker(adminClient());
    return NextResponse.json(res);
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message.slice(0, 200) }, { status: 500 });
  }
}
