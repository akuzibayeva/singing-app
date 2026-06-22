// Общие хелперы для сравнения пойманной ноты с целевой.
// Используются в PitchBall, lesson, catch-game, free-play, чтобы не дублировать
// одинаковую логику и одинаковые пороги по всему приложению.

export type MatchLevel = 'hit' | 'close' | 'miss' | 'idle';

// Дефолтные пороги в полутонах. Чуть жёстче, чем было раньше (было 2 полутона):
// hit = ±0.7 полутона (~70 центов), близко = ±1.6 полутона (~160 центов).
export const DEFAULT_HIT_TOLERANCE = 0.7;
export const DEFAULT_CLOSE_TOLERANCE = 1.6;

// Разница midi с заворачиванием в окно ±6 полутонов — чтобы пение
// на октаву выше/ниже всё равно считалось попаданием в ноту.
export function pitchDelta(detectedMidi: number, targetMidi: number): number {
  return (((detectedMidi - targetMidi) % 12) + 18) % 12 - 6;
}

export function pitchMatch(
  detectedMidi: number,
  targetMidi: number,
  hitTolerance: number = DEFAULT_HIT_TOLERANCE,
): boolean {
  return Math.abs(pitchDelta(detectedMidi, targetMidi)) <= hitTolerance;
}

export function classifyPitch(
  detectedMidi: number | null,
  targetMidi: number,
  hitTolerance: number = DEFAULT_HIT_TOLERANCE,
  closeTolerance: number = DEFAULT_CLOSE_TOLERANCE,
): MatchLevel {
  if (detectedMidi === null) return 'idle';
  const abs = Math.abs(pitchDelta(detectedMidi, targetMidi));
  if (abs <= hitTolerance) return 'hit';
  if (abs <= closeTolerance) return 'close';
  return 'miss';
}

// Сдвигаем ноты на октавы, чтобы центр мелодии лёг в центр диапазона ребёнка.
// Только кратно 12 полутонам — мелодия не «фальшивит», просто звучит выше/ниже.
export function transposeToRange<T extends { midi: number }>(
  notes: T[],
  range: { lowMidi: number; highMidi: number } | null,
): T[] {
  if (!range || !notes.length) return notes;
  const songMidis = notes.map(n => n.midi);
  const songCenter = (Math.min(...songMidis) + Math.max(...songMidis)) / 2;
  const userCenter = (range.lowMidi + range.highMidi) / 2;
  const shift = Math.round((userCenter - songCenter) / 12) * 12;
  if (shift === 0) return notes;
  return notes.map(n => ({ ...n, midi: n.midi + shift }));
}
