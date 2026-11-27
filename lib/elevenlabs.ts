const BASE = 'https://api.elevenlabs.io/v1';

async function el<T>(key: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(BASE + path, { ...init, headers: { 'xi-api-key': key, ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(init.headers || {}) } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = j?.detail;
    throw new Error(`ElevenLabs ${res.status}: ${typeof d === 'string' ? d : d?.message || JSON.stringify(d || j).slice(0, 200)}`);
  }
  return j as T;
}

export const elevenUser = (key: string) => el<{ subscription?: { tier?: string; character_count?: number; character_limit?: number } }>(key, '/user');

export async function cloneVoice(key: string, name: string, files: Blob[]): Promise<string> {
  const fd = new FormData();
  fd.append('name', name);
  fd.append('description', 'Голос владельца аккаунта ELYA. Создан с её согласия.');
  files.forEach((f, i) => fd.append('files', f, `sample-${i + 1}.webm`));
  const j = await el<{ voice_id: string }>(key, '/voices/add', { method: 'POST', body: fd });
  return j.voice_id;
}

export async function createAgent(key: string, voiceId: string, firstMessage: string, prompt: string): Promise<string> {
  const j = await el<{ agent_id: string }>(key, '/convai/agents/create', { method: 'POST', body: JSON.stringify({
    name: 'ELYA — голосовой ассистент',
    conversation_config: {
      agent: { first_message: firstMessage, language: 'ru', prompt: { prompt } },
      tts: { voice_id: voiceId, model_id: 'eleven_flash_v2_5' },
      conversation: { max_duration_seconds: 240 },
    },
    platform_settings: { overrides: { conversation_config_override: { agent: { first_message: true, prompt: { prompt: true } } } } },
  }) });
  return j.agent_id;
}

export async function outboundCall(key: string, p: { provider: 'twilio' | 'sip'; agentId: string; phoneNumberId: string; to: string; firstMessage: string; prompt: string }) {
  const path = p.provider === 'sip' ? '/convai/sip-trunk/outbound-call' : '/convai/twilio/outbound-call';
  return el<{ success?: boolean; conversation_id?: string; callSid?: string; message?: string }>(key, path, { method: 'POST', body: JSON.stringify({
    agent_id: p.agentId, agent_phone_number_id: p.phoneNumberId, to_number: p.to,
    conversation_initiation_client_data: { conversation_config_override: { agent: { first_message: p.firstMessage, prompt: { prompt: p.prompt } } } },
  }) });
}

export type Conv = { status: string; transcript?: { role: string; message: string | null }[]; metadata?: { call_duration_secs?: number }; has_audio?: boolean };
export const getConversation = (key: string, id: string) => el<Conv>(key, `/convai/conversations/${id}`);

export function transcriptText(c: Conv): string {
  return (c.transcript || []).filter((t) => t.message).map((t) => `${t.role === 'agent' ? 'Ассистент' : 'Собеседник'}: ${t.message}`).join('\n');
}
