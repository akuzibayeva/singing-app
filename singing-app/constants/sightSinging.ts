// Фаза 1.4 README — ноты-персонажи. Маппинг для нотного стана и подсказок.
// MIDI → эмодзи. Используем диатонический ряд (белые клавиши) C4–C5.

export interface NoteCharacter {
  midi: number;
  emoji: string;
  ruName: string;
  enName: string;
}

export const NOTE_CHARACTERS: NoteCharacter[] = [
  { midi: 60, emoji: '🐱', ruName: 'До',   enName: 'C4' },
  { midi: 62, emoji: '🐶', ruName: 'Ре',   enName: 'D4' },
  { midi: 64, emoji: '🐦', ruName: 'Ми',   enName: 'E4' },
  { midi: 65, emoji: '🐸', ruName: 'Фа',   enName: 'F4' },
  { midi: 67, emoji: '☀',  ruName: 'Соль', enName: 'G4' },
  { midi: 69, emoji: '🌙', ruName: 'Ля',   enName: 'A4' },
  { midi: 71, emoji: '⭐', ruName: 'Си',   enName: 'B4' },
  { midi: 72, emoji: '🐱', ruName: 'До',   enName: 'C5' },
];

export function getCharacter(midi: number): NoteCharacter | undefined {
  return NOTE_CHARACTERS.find(c => c.midi === midi);
}

// Шаг на стане (diatonic step from C4=60). Нужен для расчёта Y-позиции
// эмодзи на нотном стане.
export function midiToStaffStep(midi: number): number {
  const idx = NOTE_CHARACTERS.findIndex(c => c.midi === midi);
  return idx === -1 ? 0 : idx;
}
