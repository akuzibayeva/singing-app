import type { PitchSample } from './patternAnalyzer';

// Фаза 1.2 README — анализ вибрато. Алгоритм без FFT: считаем количество
// пересечений среднего значения midi за период (zero-crossings относительно
// mean). Каждый полный цикл синусоиды = 2 пересечения, поэтому частота
// колебаний = crossings / 2 / sec. Достаточно точно для 4–7 Гц диапазона.

export interface VibratoMetrics {
  // Гц — сколько колебаний в секунду. 0, если голос не звучал.
  frequencyHz: number;
  // Амплитуда в полутонах (полуразмах).
  amplitudeSemis: number;
  // Сколько мс голос реально звучал в анализируемом окне.
  voicedMs: number;
}

export interface VibratoResult {
  metrics: VibratoMetrics;
  // Качество: ok = есть вибрато с подходящими параметрами.
  ok: boolean;
  feedback: string;
  // 0–2 — бонус к звёздам сверх простого попадания.
  starsBonus: number;
}

// Хорошее детское вибрато — мягкое. README указывает 4–7 Гц, амплитуду берём
// 0.3–1.5 полутона (~30–150 центов). Слишком большая амплитуда = качание
// между двумя нотами, не вибрато.
const GOOD_HZ_MIN = 3.5;
const GOOD_HZ_MAX = 7.5;
const GOOD_AMP_MIN = 0.3;
const GOOD_AMP_MAX = 1.6;

const MIN_VOICED_MS = 600;

export function analyzeVibrato(samples: PitchSample[]): VibratoResult {
  const voiced = samples.filter(s => s.midi > 0);
  if (voiced.length < 6) {
    return {
      metrics: { frequencyHz: 0, amplitudeSemis: 0, voicedMs: 0 },
      ok: false,
      feedback: 'Голос почти не звучал. Спой "А-а-а" подольше!',
      starsBonus: 0,
    };
  }

  const voicedMs = voiced[voiced.length - 1].t - voiced[0].t;
  if (voicedMs < MIN_VOICED_MS) {
    return {
      metrics: { frequencyHz: 0, amplitudeSemis: 0, voicedMs },
      ok: false,
      feedback: 'Тяни ноту хотя бы 1 секунду.',
      starsBonus: 0,
    };
  }

  const midis = voiced.map(s => s.midi);
  const mean = midis.reduce((a, b) => a + b, 0) / midis.length;
  const max = Math.max(...midis);
  const min = Math.min(...midis);
  const amplitudeSemis = (max - min) / 2;

  // Zero-crossings относительно среднего. Игнорируем «нулевые» пересечения
  // (когда сэмпл сидит ровно на mean — это редкость для float, но всё же).
  let crossings = 0;
  let prevSign = midis[0] - mean;
  for (let i = 1; i < midis.length; i++) {
    const cur = midis[i] - mean;
    if (prevSign === 0) prevSign = cur;
    if (prevSign * cur < 0) {
      crossings++;
      prevSign = cur;
    }
  }
  const seconds = voicedMs / 1000;
  const frequencyHz = crossings / 2 / Math.max(0.001, seconds);

  const metrics: VibratoMetrics = { frequencyHz, amplitudeSemis, voicedMs };

  // Слишком ровно — нет вибрато (амплитуда меньше порога).
  if (amplitudeSemis < GOOD_AMP_MIN) {
    return {
      metrics,
      ok: false,
      feedback: 'Голос ровный — попробуй чуть-чуть качнуть!',
      starsBonus: 0,
    };
  }
  // Слишком большая амплитуда — качание между нотами.
  if (amplitudeSemis > GOOD_AMP_MAX) {
    return {
      metrics,
      ok: false,
      feedback: 'Слишком сильно качаешь — мягче, как маятник.',
      starsBonus: 0,
    };
  }
  if (frequencyHz < GOOD_HZ_MIN) {
    return {
      metrics,
      ok: false,
      feedback: 'Качай голосом чуть быстрее.',
      starsBonus: 0,
    };
  }
  if (frequencyHz > GOOD_HZ_MAX) {
    return {
      metrics,
      ok: false,
      feedback: 'Слишком быстро — попробуй медленнее.',
      starsBonus: 0,
    };
  }

  // В «идеальном» окне 4.5–6 Гц и 0.5–1.2 полутона — даём бонус.
  const sweetHz = frequencyHz >= 4.5 && frequencyHz <= 6;
  const sweetAmp = amplitudeSemis >= 0.5 && amplitudeSemis <= 1.2;
  const starsBonus = sweetHz && sweetAmp ? 2 : sweetHz || sweetAmp ? 1 : 0;
  return {
    metrics,
    ok: true,
    feedback: starsBonus === 2 ? 'Идеальное вибрато!' : 'Хорошее вибрато!',
    starsBonus,
  };
}
