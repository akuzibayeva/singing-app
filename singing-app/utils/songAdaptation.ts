// Фаза 2.3 README — адаптивные песни. Чисто локальная эвристика, без AI.
// Если ребёнок стабильно не попадает в ноту (по статистике hitsByMidi) — мы
// её заменяем на соседнюю, которая получается лучше. Также страхуем края
// диапазона: ноты выше/ниже vocalRange прижимаются к границе.
//
// Где применяется: lesson.tsx, free-play (через useKaraoke). Результат
// возвращает не только новые ноты, но и `swaps` — для родительского раздела
// «оригинал vs адаптация».

export interface NoteStat {
  hit: number;
  miss: number;
}

export type HitsByMidi = Record<number, NoteStat>;

export interface AdaptedNote<T> {
  note: T;
  // Был ли midi у этой ноты изменён по сравнению с тем, что пришло на вход.
  adapted: boolean;
}

export interface AdaptSummary<T extends { midi: number }> {
  notes: T[];
  // Адаптированные позиции — для UI («подсветить изменённые ноты»).
  adaptedFlags: boolean[];
  // Уникальные «свапы» — для родителя: «До#5 → Си4, потому что промахивается».
  swaps: Array<{ originalMidi: number; newMidi: number; reason: 'range' | 'misses' }>;
}

// Сколько попыток должно накопиться, чтобы доверять статистике по ноте.
const MIN_ATTEMPTS = 3;
// Доля промахов, выше которой считаем ноту проблемной.
const MISS_RATIO_THRESHOLD = 0.6;
// Насколько далеко искать замену (полутонов).
const MAX_SWAP_DISTANCE = 2;

function missRate(stat?: NoteStat): number {
  if (!stat) return 0;
  const total = stat.hit + stat.miss;
  if (total < MIN_ATTEMPTS) return 0;
  return stat.miss / total;
}

function inRange(midi: number, range: { lowMidi: number; highMidi: number } | null): boolean {
  if (!range) return true;
  return midi >= range.lowMidi && midi <= range.highMidi;
}

// Выбираем кандидатов на замену из соседей (±1, ±2 полутона), отфильтровываем
// по диапазону голоса. Сортируем по hit rate (по убыванию), при равенстве —
// предпочитаем уже знакомую ноту (с какой-то статистикой) — это создаёт
// плавную «миграцию» к удобным нотам.
function pickReplacement(
  problemMidi: number,
  hits: HitsByMidi,
  range: { lowMidi: number; highMidi: number } | null,
): number | null {
  const candidates: Array<{ midi: number; rate: number; attempts: number }> = [];
  for (let d = -MAX_SWAP_DISTANCE; d <= MAX_SWAP_DISTANCE; d++) {
    if (d === 0) continue;
    const m = problemMidi + d;
    if (!inRange(m, range)) continue;
    const stat = hits[m];
    const total = stat ? stat.hit + stat.miss : 0;
    const rate = total > 0 ? stat!.hit / total : 0.5; // неизвестные ноты — нейтральные 50%
    candidates.push({ midi: m, rate, attempts: total });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (b.rate !== a.rate) return b.rate - a.rate;
    // При равном rate — предпочитаем ноту с большей выборкой (увереннее).
    return b.attempts - a.attempts;
  });
  return candidates[0].midi;
}

// Для родительского раздела: список всех «проблемных» нот в статистике с
// предложенной заменой. Не зависит от конкретной песни — это глобальный взгляд
// на то, какие замены приложение применит к любой песне.
export function listAdaptationsForProfile(
  hits: HitsByMidi,
  range: { lowMidi: number; highMidi: number } | null,
): Array<{ originalMidi: number; newMidi: number | null; missRate: number; attempts: number }> {
  const result: Array<{ originalMidi: number; newMidi: number | null; missRate: number; attempts: number }> = [];
  for (const [midiStr, stat] of Object.entries(hits)) {
    const midi = Number(midiStr);
    const total = stat.hit + stat.miss;
    if (total < MIN_ATTEMPTS) continue;
    const rate = stat.miss / total;
    if (rate < MISS_RATIO_THRESHOLD) continue;
    result.push({
      originalMidi: midi,
      newMidi: pickReplacement(midi, hits, range),
      missRate: rate,
      attempts: total,
    });
  }
  return result.sort((a, b) => b.missRate - a.missRate);
}

export function adaptNotes<T extends { midi: number }>(
  notes: T[],
  hits: HitsByMidi,
  range: { lowMidi: number; highMidi: number } | null,
): AdaptSummary<T> {
  const adaptedFlags: boolean[] = [];
  const swapsMap = new Map<string, AdaptSummary<T>['swaps'][number]>();

  const adapted = notes.map(n => {
    // 1. Если нота вне диапазона голоса — прижимаем к границе. Это страхует
    // случай, когда transposeToRange не помог (диапазон уже мелодии).
    if (range) {
      if (n.midi < range.lowMidi) {
        const key = `${n.midi}->${range.lowMidi}`;
        if (!swapsMap.has(key)) {
          swapsMap.set(key, { originalMidi: n.midi, newMidi: range.lowMidi, reason: 'range' });
        }
        adaptedFlags.push(true);
        return { ...n, midi: range.lowMidi };
      }
      if (n.midi > range.highMidi) {
        const key = `${n.midi}->${range.highMidi}`;
        if (!swapsMap.has(key)) {
          swapsMap.set(key, { originalMidi: n.midi, newMidi: range.highMidi, reason: 'range' });
        }
        adaptedFlags.push(true);
        return { ...n, midi: range.highMidi };
      }
    }

    // 2. Нота внутри диапазона, но статистически проблемная — пробуем заменить
    // на удобного соседа.
    if (missRate(hits[n.midi]) >= MISS_RATIO_THRESHOLD) {
      const replacement = pickReplacement(n.midi, hits, range);
      if (replacement !== null && replacement !== n.midi) {
        const key = `${n.midi}->${replacement}`;
        if (!swapsMap.has(key)) {
          swapsMap.set(key, { originalMidi: n.midi, newMidi: replacement, reason: 'misses' });
        }
        adaptedFlags.push(true);
        return { ...n, midi: replacement };
      }
    }

    adaptedFlags.push(false);
    return n;
  });

  return {
    notes: adapted,
    adaptedFlags,
    swaps: Array.from(swapsMap.values()),
  };
}
