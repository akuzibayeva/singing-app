import { useCallback, useEffect, useRef, useState } from 'react';
import { Mp3Encoder } from '@breezystack/lamejs';
import { trackVoiceStart, trackVoiceStop } from './useVoiceHealth';

export interface Recording {
  id: string;
  url: string;
  durationMs: number;
  createdAt: number;
}

const BUFFER_SIZE = 4096;
const MP3_KBPS = 128;

export interface RecorderOptions {
  // Срабатывает после stop() с уже собранным blob. Удобно, чтобы внешние
  // потребители (капсула времени) могли сохранить копию, не дублируя кодирование.
  onRecorded?: (rec: Recording, blob: Blob) => void;
}

export function useRecorder(stream: MediaStream | null, opts: RecorderOptions = {}) {
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silenceRef = useRef<GainNode | null>(null);
  const encoderRef = useRef<Mp3Encoder | null>(null);
  const chunksRef = useRef<Uint8Array[]>([]);
  const startedAtRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // onRecorded храним в ref, чтобы новые ссылки колбэка не пересоздавали stop.
  const onRecordedRef = useRef(opts.onRecorded);
  onRecordedRef.current = opts.onRecorded;

  const start = useCallback(() => {
    if (!stream) {
      setError('Сначала включи микрофон');
      return;
    }
    setError(null);

    const ctx = new AudioContext();
    const sampleRate = ctx.sampleRate;
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(BUFFER_SIZE, 1, 1);
    const silence = ctx.createGain();
    silence.gain.value = 0;

    const encoder = new Mp3Encoder(1, sampleRate, MP3_KBPS);
    chunksRef.current = [];

    processor.onaudioprocess = e => {
      const input = e.inputBuffer.getChannelData(0);
      const samples = new Int16Array(input.length);
      for (let i = 0; i < input.length; i++) {
        const s = Math.max(-1, Math.min(1, input[i]));
        samples[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      const buf = encoder.encodeBuffer(samples);
      if (buf.length > 0) chunksRef.current.push(new Uint8Array(buf));
    };

    source.connect(processor);
    processor.connect(silence);
    silence.connect(ctx.destination);

    ctxRef.current = ctx;
    sourceRef.current = source;
    processorRef.current = processor;
    silenceRef.current = silence;
    encoderRef.current = encoder;
    startedAtRef.current = performance.now();
    setIsRecording(true);
    trackVoiceStart();
  }, [stream]);

  const stop = useCallback(() => {
    const encoder = encoderRef.current;
    if (!encoder) return;

    sourceRef.current?.disconnect();
    processorRef.current?.disconnect();
    silenceRef.current?.disconnect();

    const final = encoder.flush();
    if (final.length > 0) chunksRef.current.push(new Uint8Array(final));

    const blob = new Blob(chunksRef.current as BlobPart[], { type: 'audio/mpeg' });
    const url = URL.createObjectURL(blob);
    const rec: Recording = {
      id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      url,
      durationMs: performance.now() - startedAtRef.current,
      createdAt: Date.now(),
    };
    setRecordings(prev => [rec, ...prev]);
    try {
      onRecordedRef.current?.(rec, blob);
    } catch {
      // Ошибка в коллбэке не должна ломать саму запись.
    }

    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    sourceRef.current = null;
    processorRef.current = null;
    silenceRef.current = null;
    encoderRef.current = null;
    chunksRef.current = [];
    setIsRecording(false);
    trackVoiceStop();
  }, []);

  const play = useCallback(
    (id: string) => {
      const rec = recordings.find(r => r.id === id);
      if (!rec) return;
      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.onended = () => setPlayingId(null);
        audioRef.current.onpause = () => setPlayingId(null);
      }
      if (audioRef.current.src !== rec.url) audioRef.current.src = rec.url;
      audioRef.current
        .play()
        .then(() => setPlayingId(id))
        .catch(() => setError('Не удалось воспроизвести запись'));
    },
    [recordings],
  );

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setPlayingId(null);
  }, []);

  const download = useCallback(
    (id: string) => {
      const rec = recordings.find(r => r.id === id);
      if (!rec) return;
      const a = document.createElement('a');
      a.href = rec.url;
      const name = new Date(rec.createdAt)
        .toISOString()
        .slice(0, 19)
        .replace(/[:T]/g, '-');
      a.download = `karaoke-${name}.mp3`;
      a.click();
    },
    [recordings],
  );

  const remove = useCallback(
    (id: string) => {
      setRecordings(prev => {
        const target = prev.find(r => r.id === id);
        if (target) URL.revokeObjectURL(target.url);
        return prev.filter(r => r.id !== id);
      });
      if (playingId === id) {
        audioRef.current?.pause();
        setPlayingId(null);
      }
    },
    [playingId],
  );

  const clearAll = useCallback(() => {
    setRecordings(prev => {
      prev.forEach(r => URL.revokeObjectURL(r.url));
      return [];
    });
    audioRef.current?.pause();
    setPlayingId(null);
  }, []);

  useEffect(
    () => () => {
      audioRef.current?.pause();
      ctxRef.current?.close().catch(() => {});
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [],
  );

  return {
    recordings,
    isRecording,
    playingId,
    error,
    start,
    stop,
    play,
    pause,
    download,
    remove,
    clearAll,
  };
}
