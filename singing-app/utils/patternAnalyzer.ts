import { pitchDelta } from './pitchMatch';
import type { PatternKind } from '@/constants/patterns';

// Фаза 1.1 README — анализ pitch-истории на тип перехода (глиссандо/стаккато/легато).
// Принимает массив сэмплов с временной меткой и набор целевых нот.
// Возвращает результат: попали ли в стиль, в какие ноты, и краткий фидбек.

export interface PitchSample {
  t: number;       // ms от начала записи
  midi: number;    // -1 если тишина
}

export interface PatternResult {
  ok: boolean;
  hitNotes: number[];
  feedback: string;
  starsBonus: number; // 0–2 за «качество» паттерна сверх простого попадания
}

// Хит = в пределах 1.2 полутона. Шире, чем в lesson (0.7), потому что
// при движении голоса ребёнок не успевает «стабилизироваться» на ноте.
const HIT_TOL = 1.2;

function findHits(samples: PitchSample[], targets: number[]): boolean[] {
  return targets.map(t => samples.some(s => s.midi > 0 && Math.abs(pitchDelta(s.midi, t)) <= HIT_TOL));
}

// Сегменты пения — непрерывные участки, где midi > 0. Между сегментами тишина.
function segmentize(samples: PitchSample[]): { start: number; end: number; midis: number[] }[] {
  const out: { start: number; end: number; midis: number[] }[] = [];
  let cur: { start: number; end: number; midis: number[] } | null = null;
  for (const s of samples) {
    if (s.midi > 0) {
      if (!cur) cur = { start: s.t, end: s.t, midis: [s.midi] };
      else {
        cur.end = s.t;
        cur.midis.push(s.midi);
      }
    } else if (cur) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function analyzeGlissando(samples: PitchSample[], targets: number[]): PatternResult {
  // Хорошее глиссандо: оба midi-таргета захвачены, и между ними pitch
  // монотонно меняется через 3+ уникальных полутонов.
  const hits = findHits(samples, targets);
  const hitCount = hits.filter(Boolean).length;
  const voiced = samples.filter(s => s.midi > 0);
  if (voiced.length < 6) {
    return { ok: false, hitNotes: [], feedback: 'Голос почти не звучал. Попробуй ещё раз!', starsBonus: 0 };
  }
  // Уникальные округлённые midi через всю запись.
  const uniqueMidis = new Set(voiced.map(s => Math.round(s.midi)));
  const bothHit = hitCount === targets.length;
  const intermediate = uniqueMidis.size - hitCount; // примерно «сколько ещё прошли»
  if (bothHit && intermediate >= 2) {
    return {
      ok: true,
      hitNotes: targets.filter((_, i) => hits[i]),
      feedback: 'Отличное скольжение!',
      starsBonus: intermediate >= 4 ? 2 : 1,
    };
  }
  if (bothHit) {
    return {
      ok: true,
      hitNotes: targets.filter((_, i) => hits[i]),
      feedback: 'Попал в ноты, но переход был резким — поскользи плавнее.',
      starsBonus: 0,
    };
  }
  return {
    ok: false,
    hitNotes: targets.filter((_, i) => hits[i]),
    feedback: hitCount > 0 ? 'Попал в одну ноту. Скользи до второй!' : 'Попробуй спеть от низкой к высокой ноте.',
    starsBonus: 0,
  };
}

function analyzeStaccato(samples: PitchSample[], targets: number[]): PatternResult {
  // Хорошее стаккато: количество сегментов пения >= числу нот, между ними тишина.
  const segs = segmentize(samples);
  const hits = findHits(samples, targets);
  const hitCount = hits.filter(Boolean).length;
  if (segs.length === 0) {
    return { ok: false, hitNotes: [], feedback: 'Голос не услышан. Попробуй ещё!', starsBonus: 0 };
  }
  const goodSegments = segs.filter(s => s.midis.length >= 2);
  if (goodSegments.length >= targets.length && hitCount >= Math.ceil(targets.length / 2)) {
    return {
      ok: true,
      hitNotes: targets.filter((_, i) => hits[i]),
      feedback: 'Отличные точные удары!',
      starsBonus: hitCount === targets.length ? 2 : 1,
    };
  }
  if (segs.length === 1) {
    return {
      ok: false,
      hitNotes: targets.filter((_, i) => hits[i]),
      feedback: 'Это получилось как одна длинная нота. Делай паузы между нотами!',
      starsBonus: 0,
    };
  }
  return {
    ok: hitCount > 0,
    hitNotes: targets.filter((_, i) => hits[i]),
    feedback:
      hitCount === targets.length
        ? 'Попал во все ноты, но добавь больше пауз — как мячик.'
        : 'Спой каждую ноту коротко и с паузой.',
    starsBonus: 0,
  };
}

function analyzeLegato(samples: PitchSample[], targets: number[]): PatternResult {
  // Хорошее легато: один длинный сегмент пения (без тишины), в нём — обе ноты,
  // переход быстрый (немного промежуточных полутонов).
  const segs = segmentize(samples);
  const hits = findHits(samples, targets);
  const hitCount = hits.filter(Boolean).length;
  if (segs.length === 0) {
    return { ok: false, hitNotes: [], feedback: 'Голос не услышан. Попробуй ещё!', starsBonus: 0 };
  }
  // Берём самый длинный сегмент — именно в нём ищем оба midi.
  const longest = segs.reduce((a, b) => (b.midis.length > a.midis.length ? b : a));
  const longestHits = targets.map(t =>
    longest.midis.some(m => Math.abs(pitchDelta(m, t)) <= HIT_TOL),
  );
  const bothInOne = longestHits.every(Boolean);
  if (bothInOne) {
    // Чем меньше промежуточных уникальных полутонов — тем чище легато.
    const unique = new Set(longest.midis.map(m => Math.round(m))).size;
    const intermediate = Math.max(0, unique - targets.length);
    return {
      ok: true,
      hitNotes: targets.filter((_, i) => hits[i]),
      feedback: intermediate <= 1 ? 'Чистое легато!' : 'Хорошо, но чуть-чуть подскальзываешь.',
      starsBonus: intermediate <= 1 ? 2 : 1,
    };
  }
  return {
    ok: false,
    hitNotes: targets.filter((_, i) => hits[i]),
    feedback:
      hitCount > 0
        ? 'Попал, но между нотами пропадал голос — пой непрерывно.'
        : 'Попробуй спеть обе ноты подряд, не останавливая голос.',
    starsBonus: 0,
  };
}

export function analyzePattern(
  kind: PatternKind,
  samples: PitchSample[],
  targets: number[],
): PatternResult {
  switch (kind) {
    case 'glissando':
      return analyzeGlissando(samples, targets);
    case 'staccato':
      return analyzeStaccato(samples, targets);
    case 'legato':
      return analyzeLegato(samples, targets);
  }
}
