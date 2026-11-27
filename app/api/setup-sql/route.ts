import { readFile } from 'fs/promises';
import path from 'path';

export const dynamic = 'force-static';

export async function GET() {
  const sql = await readFile(path.join(process.cwd(), 'supabase', 'setup.sql'), 'utf8');
  return new Response(sql, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
