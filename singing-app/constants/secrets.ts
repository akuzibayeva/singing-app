import type { UserProfile } from '@/hooks/useUserProfile';

// Фаза 5.5 README — секретные достижения. В отличие от обычных стикеров,
// открываются за «экспериментирование» и не привязаны к конкретному экрану.
// Проверяются централизованно в hooks/useSecrets.ts.

export interface SecretDef {
  id: string;
  emoji: string;
  name: string;
  // Подсказка, видимая ребёнку до открытия (но без выдачи решения).
  hint: string;
  // Сколько «ноток» дать единоразово при открытии.
  reward: number;
  // Проверка. now передаётся для time-based секретов.
  isUnlocked(profile: UserProfile, now: Date): boolean;
}

function highestHitMidi(p: UserProfile): number {
  const hits = Object.entries(p.stats.hitsByMidi)
    .filter(([, v]) => v.hit > 0)
    .map(([m]) => Number(m));
  return hits.length ? Math.max(...hits) : 0;
}

export const SECRETS: SecretDef[] = [
  {
    id: 'sec-dragon',
    emoji: '🐉',
    name: 'Дыхание дракона',
    hint: 'Тяни одну ноту очень долго',
    reward: 15,
    isUnlocked: p => p.bestLongNoteSec >= 10,
  },
  {
    id: 'sec-high-flyer',
    emoji: '🚀',
    name: 'Покоритель высот',
    hint: 'Попади в высокую ноту (выше Ми второй октавы)',
    reward: 10,
    isUnlocked: p => highestHitMidi(p) >= 76,
  },
  {
    id: 'sec-low-bass',
    emoji: '🐳',
    name: 'Глубокий бас',
    hint: 'Попади в очень низкую ноту (ниже До)',
    reward: 10,
    isUnlocked: p => {
      const hits = Object.entries(p.stats.hitsByMidi)
        .filter(([, v]) => v.hit > 0)
        .map(([m]) => Number(m));
      return hits.length > 0 && Math.min(...hits) <= 55;
    },
  },
  {
    id: 'sec-collector',
    emoji: '🏅',
    name: 'Собиратель',
    hint: 'Набери 10 стикеров',
    reward: 10,
    isUnlocked: p => p.stickers.length >= 10,
  },
  {
    id: 'sec-rich',
    emoji: '💰',
    name: 'Богач',
    hint: 'Накопи 100 ноток',
    reward: 20,
    isUnlocked: p => p.coins >= 100,
  },
  {
    id: 'sec-dedicated',
    emoji: '👑',
    name: 'Преданный фанат',
    hint: 'Заходи 7 дней подряд',
    reward: 15,
    isUnlocked: p => p.streakDays >= 7,
  },
  {
    id: 'sec-night-owl',
    emoji: '🦉',
    name: 'Ночная сова',
    hint: 'Зайди после 9 вечера',
    reward: 5,
    isUnlocked: (_p, now) => now.getHours() >= 21,
  },
  {
    id: 'sec-early-bird',
    emoji: '🐤',
    name: 'Ранняя пташка',
    hint: 'Зайди до 8 утра',
    reward: 5,
    isUnlocked: (_p, now) => now.getHours() < 8,
  },
  {
    id: 'sec-stylish',
    emoji: '👗',
    name: 'Модник',
    hint: 'Купи 3 наряда для маскота',
    reward: 10,
    isUnlocked: p => p.inventory.length >= 3,
  },
  {
    id: 'sec-explorer',
    emoji: '🗺',
    name: 'Исследователь',
    hint: 'Открой 5 разных типов упражнений',
    reward: 10,
    isUnlocked: p => {
      // Каждый экран даёт уникальный «первый» стикер. Считаем сколько таких есть.
      const explorerTags = [
        'first-lesson',
        'patterns-first',
        'studio-first',
        'composer-first',
        'sight-singing-first',
        'harmony-first',
        'vibrato-first',
        'emotions-first',
        'duet-parent',
        'vocalise-first',
        'breathing',
        'long-5sec',
      ];
      return p.stickers.filter(s => explorerTags.includes(s)).length >= 5;
    },
  },
];

export function getSecret(id: string): SecretDef | undefined {
  return SECRETS.find(s => s.id === id);
}
