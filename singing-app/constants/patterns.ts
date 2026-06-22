// Фаза 1.1 README — интонационные паттерны (как переходить между нотами).
// База: до-мажор, ноты выбраны из удобного детского диапазона. transposeToRange
// сдвинет это под голос ребёнка.

export type PatternKind = 'glissando' | 'staccato' | 'legato';

export interface PatternDef {
  id: PatternKind;
  emoji: string;
  title: string;
  shortDesc: string;
  longDesc: string;
  mascotPrompt: string;
  // Ноты, которые ребёнок должен спеть в этом стиле.
  notes: number[];
  // Подсказка для бабла маскота.
  visualHint: string;
}

// До4 = 60, Ре4 = 62, Ми4 = 64, Соль4 = 67. Все ноты в зоне 60–67 —
// середина диапазона детского голоса, легко повторить.
export const PATTERNS: PatternDef[] = [
  {
    id: 'glissando',
    emoji: '🌊',
    title: 'Глиссандо',
    shortDesc: 'Плавный переход',
    longDesc: 'Голос скользит от одной ноты к другой, как горка',
    mascotPrompt: 'Поём как волна! Плавно скользи от низкой ноты к высокой.',
    notes: [60, 67],
    visualHint: 'у-у-У-У-У',
  },
  {
    id: 'staccato',
    emoji: '⚡',
    title: 'Стаккато',
    shortDesc: 'Отрывисто, точками',
    longDesc: 'Каждую ноту коротко и чётко, с маленькой паузой между',
    mascotPrompt: 'Поём как прыгающий мячик! Коротко, с паузами.',
    notes: [60, 64, 67],
    visualHint: 'та-та-та',
  },
  {
    id: 'legato',
    emoji: '➖',
    title: 'Легато',
    shortDesc: 'Связно, без скольжения',
    longDesc: 'Две ноты подряд без пауз — но сразу перепрыгиваем, без скольжения',
    mascotPrompt: 'Поём как одна длинная нота, но с переходом!',
    notes: [60, 65],
    visualHint: 'а-а-а...а-а-а',
  },
];

export function getPattern(id: PatternKind): PatternDef {
  return PATTERNS.find(p => p.id === id) ?? PATTERNS[0];
}
