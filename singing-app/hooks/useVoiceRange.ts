import { useCallback, useEffect, useRef, useState } from 'react';
import { useAudioPitch, type PitchData } from './useAudioPitch';

export type RangePhase = 'idle' | 'low' | 'lowDone' | 'high' | 'highDone' | 'finished';

const SAMPLE_DURATION_MS = 5000;

function percentile(arr: number[], p: number): number {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor(sorted.length * p)));
  return sorted[idx];
}

export function useVoiceRange() {
  const [phase, setPhase] = useState<RangePhase>('idle');
  const [progress, setProgress] = useState(0);
  const [lowMidi, setLowMidi] = useState<number | null>(null);
  const [highMidi, setHighMidi] = useState<number | null>(null);

  const samplesRef = useRef<number[]>([]);
  const startTimeRef = useRef<number | null>(null);
  const phaseRef = useRef<RangePhase>('idle');
  phaseRef.current = phase;

  const handlePitch = useCallback((p: PitchData | null) => {
    if (!p) return;
    if (phaseRef.current === 'low' || phaseRef.current === 'high') {
      samplesRef.current.push(p.midi);
    }
  }, []);

  const audio = useAudioPitch(handlePitch);

  const startCapture = useCallback((targetPhase: 'low' | 'high') => {
    samplesRef.current = [];
    setPhase(targetPhase);
    startTimeRef.current = Date.now();
    setProgress(0);
  }, []);

  useEffect(() => {
    if (phase !== 'low' && phase !== 'high') return;
    const id = setInterval(() => {
      if (startTimeRef.current === null) return;
      const elapsed = Date.now() - startTimeRef.current;
      const p = Math.min(elapsed / SAMPLE_DURATION_MS, 1);
      setProgress(p);
      if (p >= 1) {
        const samples = samplesRef.current;
        if (phase === 'low') {
          const low = samples.length ? Math.round(percentile(samples, 0.1)) : 55;
          setLowMidi(low);
          setPhase('lowDone');
        } else {
          const high = samples.length ? Math.round(percentile(samples, 0.9)) : 72;
          setHighMidi(high);
          setPhase('highDone');
        }
      }
    }, 50);
    return () => clearInterval(id);
  }, [phase]);

  const reset = useCallback(() => {
    setPhase('idle');
    setLowMidi(null);
    setHighMidi(null);
    samplesRef.current = [];
    setProgress(0);
  }, []);

  return {
    phase,
    progress,
    lowMidi,
    highMidi,
    isListening: audio.isListening,
    pitch: audio.pitch,
    error: audio.error,
    startMic: audio.start,
    stopMic: audio.stop,
    startCapture,
    reset,
    setPhase,
  };
}

// Дубль удалён — функция переехала в utils/pitchMatch.ts.
export { transposeToRange } from '@/utils/pitchMatch';
