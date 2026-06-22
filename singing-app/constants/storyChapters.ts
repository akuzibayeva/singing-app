import type { UserProfile } from '@/hooks/useUserProfile';

// Фаза 9.1 README — сюжетный режим. Маскот «потерялся» и идёт домой через 7
// островов. Каждая глава = существующий экран + условие завершения по стикеру.
// Прохождение даёт нарратив, но не дублирует контент: ребёнок учится в тех
// же экранах, что и в свободном режиме.

export interface StoryChapter {
  id: string;
  title: string;
  emoji: string;
  // Кто встречает на острове.
  npc: { emoji: string; name: string };
  // Маскот рассказывает перед заданием и после.
  intro: string;
  outro: string;
  // Что нужно сделать — ссылка на существующий экран.
  href: string;
  hrefLabel: string;
  // Глава пройдена, когда выполняется этот предикат — обычно по стикеру.
  isDone(p: UserProfile): boolean;
}

const has = (sticker: string) => (p: UserProfile) => p.stickers.includes(sticker);

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'rhythm',
    title: 'Остров Ритма',
    emoji: '🥁',
    npc: { emoji: '🦔', name: 'Ёжик-барабанщик' },
    intro: 'На этом острове все слышат ритм. Поймай 10 нот!',
    outro: 'Молодец! Ритм — это сердце музыки. Ёжик пропустил тебя дальше.',
    href: '/catch-game',
    hrefLabel: '🎯 Поймай ноту',
    isDone: has('catch-game'),
  },
  {
    id: 'breath',
    title: 'Остров Дыхания',
    emoji: '🌬',
    npc: { emoji: '🐢', name: 'Черепаха-мудрец' },
    intro: 'Без дыхания не споёшь. Надуй большой шарик дыханием!',
    outro: 'Вот это лёгкие! Черепаха подарила тебе ветер в паруса.',
    href: '/breathing',
    hrefLabel: '🌬 Дыхание',
    isDone: has('breathing'),
  },
  {
    id: 'melody',
    title: 'Остров Мелодии',
    emoji: '🎵',
    npc: { emoji: '🦊', name: 'Лиса-учительница' },
    intro: 'Пройди свой первый урок — спой ноты по очереди.',
    outro: 'Прекрасно! Теперь ты знаешь, как складываются мелодии.',
    href: '/lesson',
    hrefLabel: '🎼 Урок',
    isDone: has('first-lesson'),
  },
  {
    id: 'ear',
    title: 'Остров Слуха',
    emoji: '👂',
    npc: { emoji: '🐰', name: 'Зайчик-слухач' },
    intro: 'Здесь все слушают. Угадай 5 нот подряд!',
    outro: 'Какой острый слух! Зайчик удивлён.',
    href: '/ear-training',
    hrefLabel: '👂 Тренировка слуха',
    isDone: (p) =>
      p.stickers.includes('ear-streak-5') || p.stickers.includes('ear-10'),
  },
  {
    id: 'voice',
    title: 'Остров Голоса',
    emoji: '🎙',
    npc: { emoji: '🦉', name: 'Сова-наставник' },
    intro: 'Спой паттерн — глиссандо, стаккато или легато.',
    outro: 'Ты учишься управлять голосом, как настоящий артист.',
    href: '/patterns',
    hrefLabel: '🌊 Паттерны',
    isDone: has('patterns-first'),
  },
  {
    id: 'emotion',
    title: 'Остров Эмоций',
    emoji: '🎭',
    npc: { emoji: '🐻', name: 'Медведь-актёр' },
    intro: 'Спой одну фразу четырьмя разными эмоциями!',
    outro: 'Браво! Песни без чувств — пустые. У тебя получилось.',
    href: '/emotions',
    hrefLabel: '🎭 Эмоции',
    isDone: has('emotions-first'),
  },
  {
    id: 'home',
    title: 'Дом',
    emoji: '🏠',
    npc: { emoji: '🎤', name: 'Концерт' },
    intro: 'Ты добрался домой! Спой любимую песню в свободном режиме.',
    outro: 'Это была твоя история! Ты помог мне вернуться домой 🏠',
    href: '/(tabs)/explore',
    hrefLabel: '🎤 Концерт',
    isDone: (p) => p.lessonsCompleted.length >= 1, // финальная глава — открытая
  },
];

export function isStoryComplete(p: UserProfile): boolean {
  return p.storyProgress >= STORY_CHAPTERS.length;
}
