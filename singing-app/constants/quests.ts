import type { UserProfile, DailyQuestsState } from '@/hooks/useUserProfile';

// Фаза 5.2 README — пул ежедневных квестов. Каждый квест — лёгкая задача,
// которая проверяется по «срезу» (baseline) профиля начала дня. Если
// сегодняшний прогресс ≥ цели — квест выполнен.

export interface Quest {
  id: string;
  emoji: string;
  title: string;
  hint: string;
  // Куда отправить ребёнка тапом на квест — экран в роутере.
  href: string;
  // Сколько «ноток» даём за выполнение.
  reward: number;
  // Возвращает true если квест выполнен сегодня. baseline зафиксирован при
  // создании дневного слота, чтобы прогресс считался только за день.
  isDone(profile: UserProfile, baseline: DailyQuestsState['baseline']): boolean;
}

const stickersGainedToday = (p: UserProfile, b: DailyQuestsState['baseline']) =>
  p.stickers.filter(s => !b.stickers.includes(s));

export const QUESTS: Quest[] = [
  {
    id: 'lesson-today',
    emoji: '🎓',
    title: 'Пройти урок',
    hint: 'Открой остров «Урок 1» и пройди до конца',
    href: '/lesson',
    reward: 5,
    isDone: (p, b) => p.lessonsCompleted.length > b.lessonsCount,
  },
  {
    id: 'catch-today',
    emoji: '⭐',
    title: 'Поиграй в «Поймай ноту»',
    hint: 'Поймай хоть одну звёздочку голосом',
    href: '/catch-game',
    reward: 5,
    isDone: (p, b) => stickersGainedToday(p, b).some(s => s === 'catch-game') || p.stats.notesHit > b.notesHit + 5,
  },
  {
    id: 'long-3',
    emoji: '🫁',
    title: 'Подержи ноту 3 секунды',
    hint: 'Открой «Длинная нота» и тяни',
    href: '/long-note',
    reward: 5,
    isDone: (p) => p.bestLongNoteSec >= 3,
  },
  {
    id: 'long-5',
    emoji: '🐉',
    title: 'Подержи ноту 5 секунд',
    hint: 'Дыхание дракона! Тяни как можно дольше',
    href: '/long-note',
    reward: 8,
    isDone: (p) => p.bestLongNoteSec >= 5,
  },
  {
    id: 'vocalises-today',
    emoji: '🎼',
    title: 'Сделай распевку',
    hint: 'Простые «ма-мэ-ми» перед пением',
    href: '/vocalises',
    reward: 5,
    isDone: (p, b) => stickersGainedToday(p, b).some(s => s.startsWith('vocalise')),
  },
  {
    id: 'ear-today',
    emoji: '👂',
    title: 'Послушай и угадай',
    hint: 'Открой тренировку слуха',
    href: '/ear-training',
    reward: 5,
    isDone: (p, b) => stickersGainedToday(p, b).some(s => s.startsWith('ear-')),
  },
  {
    id: 'studio-today',
    emoji: '🎙',
    title: 'Запиши себя в студии',
    hint: 'Запиши голос с эффектом',
    href: '/studio',
    reward: 8,
    isDone: (p, b) => stickersGainedToday(p, b).some(s => s === 'studio-first'),
  },
  {
    id: 'patterns-today',
    emoji: '🌊',
    title: 'Спой паттерн',
    hint: 'Глиссандо, стаккато или легато',
    href: '/patterns',
    reward: 6,
    isDone: (p, b) => stickersGainedToday(p, b).some(s => s === 'patterns-first'),
  },
  {
    id: 'tongue-today',
    emoji: '👅',
    title: 'Скажи скороговорку',
    hint: 'Чётко и без запинки',
    href: '/tongue-twisters',
    reward: 5,
    isDone: (p, b) => stickersGainedToday(p, b).some(s => s.startsWith('articulation')),
  },
  {
    id: 'breathing-today',
    emoji: '🌬',
    title: 'Надуй шарик',
    hint: 'Дыхательное упражнение',
    href: '/breathing',
    reward: 5,
    isDone: (p, b) => stickersGainedToday(p, b).some(s => s === 'breathing'),
  },
  {
    id: 'compose-today',
    emoji: '🎶',
    title: 'Сочини мелодию',
    hint: 'Спой что-то — приложение запишет',
    href: '/compose',
    reward: 8,
    isDone: (p, b) => stickersGainedToday(p, b).some(s => s === 'composer-first'),
  },
  {
    id: 'warmup-today',
    emoji: '🔥',
    title: 'Сделай разогрев',
    hint: 'Перед пением — 30 секунд',
    href: '/warmup',
    reward: 4,
    // Разогрев не пишется в стикеры — но при завершении он озвучивается и пользователь
    // нажмёт «Готово!». Без надёжной метки — используем приближение: было ли пение
    // сегодня вообще (singMinutesByDate > 0). Лучше, чем ничего.
    isDone: (p) => {
      const today = new Date();
      const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      return (p.voiceHealth.singMinutesByDate[key] ?? 0) >= 1;
    },
  },
];

export function getQuest(id: string): Quest | undefined {
  return QUESTS.find(q => q.id === id);
}

// Детерминированный выбор 3 квестов по дате — чтобы при перезаходе в тот же
// день показывались те же квесты, а не новые случайные.
export function pickDailyQuestIds(dateKey: string): string[] {
  // Простой hash от строки даты.
  let h = 0;
  for (let i = 0; i < dateKey.length; i++) h = (h * 31 + dateKey.charCodeAt(i)) >>> 0;
  const indices = new Set<number>();
  const picked: string[] = [];
  let cursor = h;
  while (picked.length < 3 && indices.size < QUESTS.length) {
    cursor = (cursor * 1103515245 + 12345) >>> 0;
    const idx = cursor % QUESTS.length;
    if (!indices.has(idx)) {
      indices.add(idx);
      picked.push(QUESTS[idx].id);
    }
  }
  return picked;
}

export const ALL_DONE_BONUS = 10;
