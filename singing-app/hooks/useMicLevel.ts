import { useCallback, useEffect, useRef, useState } from 'react';
import { trackVoiceStart, trackVoiceStop } from './useVoiceHealth';

export function useMicLevel() {
  const [isListening, setIsListening] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const bufRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const rafRef = useRef<number | null>(null);
  const onLevelRef = useRef<((v: number) => void) | null>(null);

  const setOnLevel = useCallback((fn: (v: number) => void) => {
    onLevelRef.current = fn;
  }, []);

  const tick = useCallback(() => {
    const a = analyserRef.current;
    const buf = bufRef.current;
    if (!a || !buf) return;
    a.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    const normalized = Math.min(1, rms * 6);
    setLevel(normalized);
    onLevelRef.current?.(normalized);
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const start = useCallback(async () => {
    try {
      setError(null);
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      streamRef.current = mic;
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyserRef.current = analyser;
      bufRef.current = new Float32Array(analyser.fftSize) as Float32Array<ArrayBuffer>;
      const source = ctx.createMediaStreamSource(mic);
      source.connect(analyser);
      setIsListening(true);
      trackVoiceStart();
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setError('Нет доступа к микрофону');
    }
  }, [tick]);

  const stop = useCallback(() => {
    const wasListening = !!streamRef.current;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    ctxRef.current?.close();
    ctxRef.current = null;
    analyserRef.current = null;
    bufRef.current = null;
    streamRef.current = null;
    setIsListening(false);
    setLevel(0);
    if (wasListening) trackVoiceStop();
  }, []);

  useEffect(() => {
    return () => stop();
  }, []);

  return { isListening, level, error, start, stop, setOnLevel };
}
