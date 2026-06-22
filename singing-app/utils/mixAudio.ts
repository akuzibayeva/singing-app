// Фаза 4.4 — микширование нескольких аудиозаписей в одну дорожку. Берём
// готовые MP3-blob от каждого участника, декодируем в AudioBuffer, кладём
// все в OfflineAudioContext параллельно и рендерим в WAV. Без сервера и без
// внешних библиотек (lamejs уже есть, но рендерим в WAV — он проще и
// открывается всеми браузерами).

import { Mp3Encoder } from '@breezystack/lamejs';

export interface MixTrack {
  blob: Blob;
  // Множитель громкости 0..1. По умолчанию 1.
  gain?: number;
}

// Декодируем blob в AudioBuffer через временный AudioContext. Используем
// общий ctx — но тут создаём одноразовый, чтобы не утечь.
async function blobToBuffer(blob: Blob, ctx: AudioContext): Promise<AudioBuffer> {
  const arrBuf = await blob.arrayBuffer();
  return await ctx.decodeAudioData(arrBuf);
}

export async function mixTracks(tracks: MixTrack[]): Promise<Blob> {
  if (tracks.length === 0) throw new Error('mixTracks: пустой список дорожек');

  // Декодируем все блобы. Используем «нормальный» AudioContext для decodeAudioData —
  // OfflineAudioContext тоже умеет, но в части браузеров капризничает.
  const probeCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  let buffers: AudioBuffer[];
  try {
    buffers = await Promise.all(tracks.map(t => blobToBuffer(t.blob, probeCtx)));
  } finally {
    try { probeCtx.close(); } catch {}
  }

  // Длительность микса = самая длинная дорожка (плюс маленький хвост на затухание).
  const sampleRate = buffers[0].sampleRate;
  const longestSec = Math.max(...buffers.map(b => b.duration));
  const lengthFrames = Math.ceil((longestSec + 0.2) * sampleRate);

  // OfflineAudioContext в моно — экономит память и плеер всё равно ужмёт.
  const offline = new (window as any).OfflineAudioContext(1, lengthFrames, sampleRate) as OfflineAudioContext;

  buffers.forEach((buf, i) => {
    const src = offline.createBufferSource();
    src.buffer = buf;
    const g = offline.createGain();
    g.gain.value = tracks[i].gain ?? 1;
    // Нормализуем громкость относительно числа дорожек, чтобы микс не клипнул.
    g.gain.value *= 1 / Math.max(1, Math.sqrt(buffers.length));
    src.connect(g).connect(offline.destination);
    src.start(0);
  });

  const rendered = await offline.startRendering();

  // AudioBuffer → MP3 (через lamejs, уже используется в useRecorder). Это даёт
  // знакомый формат, который потом отдадим в useStudioRecordings.
  return audioBufferToMp3Blob(rendered);
}

function audioBufferToMp3Blob(buf: AudioBuffer): Blob {
  const samples = new Int16Array(buf.length);
  const channel = buf.getChannelData(0);
  for (let i = 0; i < channel.length; i++) {
    const s = Math.max(-1, Math.min(1, channel[i]));
    samples[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const encoder = new Mp3Encoder(1, buf.sampleRate, 128);
  const chunks: Uint8Array[] = [];
  // Кодируем порциями по 1152 семпла — стандартный размер кадра MP3.
  const blockSize = 1152;
  for (let i = 0; i < samples.length; i += blockSize) {
    const slice = samples.subarray(i, i + blockSize);
    const out = encoder.encodeBuffer(slice);
    if (out.length > 0) chunks.push(new Uint8Array(out));
  }
  const tail = encoder.flush();
  if (tail.length > 0) chunks.push(new Uint8Array(tail));
  return new Blob(chunks as BlobPart[], { type: 'audio/mpeg' });
}
