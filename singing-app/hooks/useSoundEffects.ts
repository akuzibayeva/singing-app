import { useCallback, useRef } from 'react';

export function useSoundEffects() {
  const ctxRef = useRef<AudioContext | null>(null);

  const getCtx = useCallback(() => {
    if (typeof window === 'undefined') return null;
    if (!ctxRef.current) {
      try {
        ctxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      } catch {
        return null;
      }
    }
    return ctxRef.current;
  }, []);

  const playTone = useCallback(
    (frequency: number, duration: number, type: OscillatorType = 'sine', volume = 0.18) => {
      const ctx = getCtx();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      osc.connect(gain);
      gain.connect(ctx.destination);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    },
    [getCtx],
  );

  const ding = useCallback(() => {
    playTone(880, 0.18, 'sine', 0.15);
    setTimeout(() => playTone(1320, 0.22, 'sine', 0.12), 80);
  }, [playTone]);

  const cheer = useCallback(() => {
    [523, 659, 784, 1047].forEach((f, i) =>
      setTimeout(() => playTone(f, 0.22, 'triangle', 0.14), i * 110),
    );
  }, [playTone]);

  const fanfare = useCallback(() => {
    [523, 659, 784, 1047, 1319].forEach((f, i) =>
      setTimeout(() => playTone(f, 0.3, 'triangle', 0.16), i * 130),
    );
  }, [playTone]);

  const whoosh = useCallback(() => {
    const ctx = getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
    osc.start();
    osc.stop(ctx.currentTime + 0.32);
  }, [getCtx]);

  const pop = useCallback(() => {
    playTone(660, 0.08, 'square', 0.1);
  }, [playTone]);

  return { ding, cheer, fanfare, whoosh, pop };
}
