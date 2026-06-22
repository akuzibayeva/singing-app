import { useCallback, useRef } from 'react';
import type { PitchData } from './useAudioPitch';

// Фаза 2.5 README — распознавание настроения по голосу. Чисто локальная
// эвристика, без AI и без сложного сигнал-процессинга: набираем 10 секунд
// pitch-сэмплов (через уже существующий useAudioPitch) и считаем три
// показателя:
//   • vocalDensity — доля времени, когда голос звучал
//   • avgMidi — средний высокий/низкий регистр
//   • midiVariance — разброс (играется ли ребёнок голосом)
// На их основе — один из трёх настроений, либо «normal» (не показываем).

export type Mood = 'calm' | 'energetic' | 'normal';

export interface MoodResult {
  mood: Mood;
  vocalDensity: number;
  avgMidi: number;
  midiVariance: number;
  sampleCount: number;
}

interface MoodDetectorOpts {
  onComplete: (result: MoodResult) => void;
  durationMs?: number;
}

const DEFAULT_DURATION_MS = 10000;

function variance(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sumSq = values.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  return Math.sqrt(sumSq / values.length);
}

function classify(densityRatio: number, avgMidi: number, midiVar: number): Mood {
  // Очень мало голоса или вообще тишина → спокойное/застенчивое настроение.
  if (densityRatio < 0.3) return 'calm';
  // Высокий регистр или активная игра голосом → энергичное.
  if (avgMidi >= 67 || midiVar >= 4) return 'energetic';
  // Низкий регистр со стабильным pitch — тоже спокойное.
  if (avgMidi <= 60 && midiVar < 3) return 'calm';
  return 'normal';
}

export function useMoodDetector(opts: MoodDetectorOpts) {
  const { onComplete } = opts;
  const durationMs = opts.durationMs ?? DEFAULT_DURATION_MS;
  const samplesRef = useRef<Array<{ midi: number | null; ts: number }>>([]);
  const startedAtRef = useRef<number | null>(null);
  const totalFramesRef = useRef(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const start = useCallback(() => {
    samplesRef.current = [];
    totalFramesRef.current = 0;
    completedRef.current = false;
    startedAtRef.current = Date.now();
  }, []);

  const reset = useCallback(() => {
    samplesRef.current = [];
    totalFramesRef.current = 0;
    completedRef.current = false;
    startedAtRef.current = null;
  }, []);

  // Скармливаем pitch из useAudioPitch. Принимает null (тишина) — это важно
  // для метрики vocalDensity, без неё не отличишь «молчит» от «отвернулся».
  const feed = useCallback(
    (p: PitchData | null) => {
      if (startedAtRef.current === null || completedRef.current) return;
      totalFramesRef.current += 1;
      if (p !== null) {
        samplesRef.current.push({ midi: p.midi, ts: Date.now() });
      }

      const elapsed = Date.now() - startedAtRef.current;
      if (elapsed < durationMs) return;

      // Окно набрано — считаем итоги один раз.
      completedRef.current = true;
      const total = totalFramesRef.current;
      const voiced = samplesRef.current.filter(s => s.midi !== null).map(s => s.midi as number);
      const vocalDensity = total > 0 ? voiced.length / total : 0;
      const avgMidi = voiced.length > 0
        ? voiced.reduce((a, b) => a + b, 0) / voiced.length
        : 0;
      const midiVariance = variance(voiced);
      const mood = classify(vocalDensity, avgMidi, midiVariance);

      startedAtRef.current = null;
      onCompleteRef.current({
        mood,
        vocalDensity,
        avgMidi,
        midiVariance,
        sampleCount: voiced.length,
      });
    },
    [durationMs],
  );

  return { start, feed, reset };
}
