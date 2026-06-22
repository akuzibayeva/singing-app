import type { UserProfile } from '@/hooks/useUserProfile';

// Фаза 5.4 + 5.6 README — личные рекорды и «коллекция звуков». Все значения
// вычисляются из существующего profile: новых полей не вводим, чтобы не
// расширять схему лишний раз. Если нужное поле появится позже — добавим.

const NOTE_NAMES_RU = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];

export function midiName(midi: number): string {
  const idx = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES_RU[idx]}${oct}`;
}

export interface PersonalBests {
  longestNoteSec: number;
  highestHitMidi: number | null;
  lowestHitMidi: number | null;
  topNotes: { midi: number; hit: number; miss: number; rate: number }[];
  accuracyPct: number;
  totalStars: number;
  lessonsDone: number;
  stickersEarned: number;
  weekMinutes: number;
  totalNotesAttempted: number;
}

function lastNDays(n: number): string[] {
  const out: string[] = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d);
    x.setDate(d.getDate() - i);
    out.push(
      `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`,
    );
  }
  return out;
}

export function computePersonalBests(profile: UserProfile): PersonalBests {
  const entries = Object.entries(profile.stats.hitsByMidi).map(([midi, h]) => ({
    midi: Number(midi),
    hit: h.hit,
    miss: h.miss,
    rate: h.hit / Math.max(1, h.hit + h.miss),
  }));

  // Высочайшая/низшая нота — только из тех midi, в которые хотя бы один раз
  // ПОПАЛИ. Иначе мажорный mismatch (попытка спеть на октаву ниже) дал бы
  // обманчивые «рекорды».
  const hitOnly = entries.filter(e => e.hit > 0).map(e => e.midi);
  const highestHitMidi = hitOnly.length ? Math.max(...hitOnly) : null;
  const lowestHitMidi = hitOnly.length ? Math.min(...hitOnly) : null;

  const topNotes = entries
    .filter(e => e.hit + e.miss >= 3)
    .sort((a, b) => b.rate - a.rate || b.hit - a.hit)
    .slice(0, 5);

  const totalAttempt = profile.stats.notesAttempted;
  const accuracyPct =
    totalAttempt > 0 ? Math.round((profile.stats.notesHit / totalAttempt) * 100) : 0;

  const days = lastNDays(7);
  const weekMinutes = days.reduce(
    (s, d) => s + (profile.stats.minutesByDate[d] ?? 0),
    0,
  );

  return {
    longestNoteSec: profile.bestLongNoteSec ?? 0,
    highestHitMidi,
    lowestHitMidi,
    topNotes,
    accuracyPct,
    totalStars: profile.totalStars,
    lessonsDone: profile.lessonsCompleted.length,
    stickersEarned: profile.stickers.length,
    weekMinutes,
    totalNotesAttempted: totalAttempt,
  };
}
