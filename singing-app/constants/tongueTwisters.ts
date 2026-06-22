// Скороговорки для упражнения на артикуляцию.
// keywords — ключевые слова в нижнем регистре без знаков препинания.
// Web Speech API часто путает окончания и пропускает короткие слова,
// поэтому зачёт идёт по доле совпавших ключевых слов, а не по точному равенству.

export interface TongueTwister {
  id: string;
  text: string;
  emoji: string;
  keywords: string[];
  difficulty: 'easy' | 'medium' | 'hard';
}

export const TONGUE_TWISTERS: TongueTwister[] = [
  {
    id: 'ehal-greka',
    text: 'Ехал Грека через реку',
    keywords: ['ехал', 'грека', 'через', 'реку'],
    emoji: '🚣',
    difficulty: 'easy',
  },
  {
    id: 'sasha',
    text: 'Шла Саша по шоссе и сосала сушку',
    keywords: ['шла', 'саша', 'шоссе', 'сосала', 'сушку'],
    emoji: '🚶',
    difficulty: 'easy',
  },
  {
    id: 'karl-klara',
    text: 'Карл у Клары украл кораллы',
    keywords: ['карл', 'клары', 'украл', 'кораллы'],
    emoji: '👑',
    difficulty: 'medium',
  },
  {
    id: 'topot',
    text: 'От топота копыт пыль по полю летит',
    keywords: ['топота', 'копыт', 'пыль', 'полю', 'летит'],
    emoji: '🐎',
    difficulty: 'medium',
  },
  {
    id: 'kolpak',
    text: 'Сшит колпак не по-колпаковски',
    keywords: ['сшит', 'колпак', 'колпаковски'],
    emoji: '🎩',
    difficulty: 'hard',
  },
  {
    id: 'bik',
    text: 'Бык тупогуб, тупогубенький бычок',
    keywords: ['бык', 'тупогуб', 'бычок'],
    emoji: '🐂',
    difficulty: 'hard',
  },
];

// Нормализация: латиница в нижний регистр недостаточна — нужно ещё убрать
// знаки препинания и схлопнуть пробелы, иначе «реку.» не сравнится с «реку».
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-zа-яё\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreTranscript(transcript: string, keywords: string[]): number {
  if (keywords.length === 0) return 1;
  const norm = ' ' + normalize(transcript) + ' ';
  const hit = keywords.filter(k => norm.includes(' ' + k.toLowerCase())).length;
  return hit / keywords.length;
}
