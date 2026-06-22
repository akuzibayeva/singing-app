export interface LessonNote {
  label: string;
  note: string;
  octave: number;
  midi: number;
  emoji: string;
  color: string;
}

export interface LessonDef {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  holdSeconds: number;
  notes: LessonNote[];
}

export interface LevelDef {
  id: 1 | 2 | 3 | 4;
  name: string;
  description: string;
  emoji: string;
  ageLabel: string;
  color: string;
  lesson1: LessonDef;
}

const BEGINNER_LESSON: LessonDef = {
  id: 'beginner-1',
  title: 'Урок 1',
  subtitle: 'Знакомство с нотами',
  description: 'Спой каждую ноту и удержи её 1.5 секунды',
  holdSeconds: 1.5,
  notes: [
    { label: 'До',   note: 'C', octave: 4, midi: 60, emoji: '🌱', color: '#2ECC71' },
    { label: 'Ре',   note: 'D', octave: 4, midi: 62, emoji: '🌿', color: '#3498DB' },
    { label: 'Ми',   note: 'E', octave: 4, midi: 64, emoji: '🌸', color: '#9B59B6' },
    { label: 'Фа',   note: 'F', octave: 4, midi: 65, emoji: '🌺', color: '#E74C3C' },
    { label: 'Соль', note: 'G', octave: 4, midi: 67, emoji: '⭐', color: '#F39C12' },
  ],
};

const INTERMEDIATE_LESSON: LessonDef = {
  id: 'elem-1',
  title: 'Урок 1',
  subtitle: 'Интонация',
  description: 'Точно попади в каждую ноту и удержи 2 секунды',
  holdSeconds: 2,
  notes: [
    { label: 'До',   note: 'C', octave: 4, midi: 60, emoji: '🎵', color: '#2ECC71' },
    { label: 'Ми',   note: 'E', octave: 4, midi: 64, emoji: '🎵', color: '#9B59B6' },
    { label: 'Соль', note: 'G', octave: 4, midi: 67, emoji: '🎵', color: '#F39C12' },
    { label: 'До',   note: 'C', octave: 5, midi: 72, emoji: '🎵', color: '#E94560' },
    { label: 'Ля',   note: 'A', octave: 4, midi: 69, emoji: '🎵', color: '#3498DB' },
  ],
};

export const LEVELS: LevelDef[] = [
  {
    id: 1,
    name: 'Начинающий',
    description: 'Пою первый раз — хочу научиться с нуля',
    emoji: '🌱',
    ageLabel: 'Любой возраст',
    color: '#2ECC71',
    lesson1: BEGINNER_LESSON,
  },
  {
    id: 2,
    name: 'Элементарный',
    description: 'Знаю несколько нот, хочу петь точнее',
    emoji: '🌿',
    ageLabel: 'Есть базовый опыт',
    color: '#3498DB',
    lesson1: INTERMEDIATE_LESSON,
  },
  {
    id: 3,
    name: 'Средний',
    description: 'Пою мелодии, хочу улучшить технику',
    emoji: '🌳',
    ageLabel: 'Опытный ученик',
    color: '#9B59B6',
    lesson1: INTERMEDIATE_LESSON,
  },
  {
    id: 4,
    name: 'Продвинутый',
    description: 'Хочу развить диапазон и сложные мелодии',
    emoji: '🌟',
    ageLabel: 'Продвинутый уровень',
    color: '#F39C12',
    lesson1: INTERMEDIATE_LESSON,
  },
];

export function getLevelDef(id: number): LevelDef {
  return LEVELS.find(l => l.id === id) ?? LEVELS[0];
}

export function midiFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
