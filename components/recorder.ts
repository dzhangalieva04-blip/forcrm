'use client';
import { useEffect, useRef, useState } from 'react';

export function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac']) if (MediaRecorder.isTypeSupported(m)) return m;
  return '';
}

// Запись голоса в браузере: таймер, автостоп и индикатор громкости.
export function useRecorder(maxSec: number) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stats = useRef({ sum: 0, n: 0, clipped: 0 });
  const rec = useRef<MediaRecorder | null>(null);
  const cleanup = useRef<() => void>(() => undefined);

  const stop = () => { if (rec.current && rec.current.state !== 'inactive') rec.current.stop(); };
  const start = async () => {
    setError(null); setBlob(null); setSeconds(0); stats.current = { sum: 0, n: 0, clipped: 0 };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = pickMime();
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: BlobPart[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const ctx = new AudioContext();
      const an = ctx.createAnalyser(); an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const t0 = Date.now();
      const iv = setInterval(() => {
        an.getByteTimeDomainData(buf);
        let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128) / 128);
        setLevel(peak); stats.current.sum += peak; stats.current.n++; if (peak > 0.98) stats.current.clipped++;
        const s = Math.floor((Date.now() - t0) / 1000); setSeconds(s);
        if (s >= maxSec) r.stop();
      }, 100);
      r.onstop = () => { clearInterval(iv); stream.getTracks().forEach((t) => t.stop()); ctx.close(); setRecording(false); setLevel(0); setBlob(new Blob(chunks, { type: r.mimeType || 'audio/webm' })); };
      cleanup.current = () => { clearInterval(iv); stream.getTracks().forEach((t) => t.stop()); };
      rec.current = r; r.start(250); setRecording(true);
    } catch { setError('Нет доступа к микрофону. Разрешите микрофон для этого сайта (значок замка в адресной строке) и попробуйте снова.'); }
  };
  useEffect(() => () => cleanup.current(), []);
  const quality = () => {
    const avg = stats.current.n ? stats.current.sum / stats.current.n : 0;
    if (avg < 0.04) return 'Очень тихо — говорите ближе к микрофону.';
    if (stats.current.clipped > stats.current.n * 0.05) return 'Слишком громко, звук искажается — отодвиньтесь от микрофона.';
    return null;
  };
  return { start, stop, recording, seconds, level, blob, setBlob, error, quality };
}
