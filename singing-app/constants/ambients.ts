// Фаза 3.4 README — звуки природы. Все ambient-фоны генерируются программно
// через Web Audio API (см. useAmbient), без файлов и без бюджета на сэмплы.

export type AmbientId = 'forest' | 'sea' | 'rain' | 'night' | 'mountains';

export interface Ambient {
  id: AmbientId;
  emoji: string;
  name: string;
  // 1–2 предложения от маскота при входе в сцену.
  intro: string;
  // Подсказка к медитации: какую гласную тянуть, в какой ноте.
  meditationHint: string;
  // Цветовая тема — фон экрана, рамка карточки.
  bg: string;
  bgSoft: string;
  accent: string;
}

export const AMBIENTS: Ambient[] = [
  {
    id: 'forest',
    emoji: '🌲',
    name: 'Лес',
    intro: 'Закрой глаза и послушай лесные звуки. Слышишь, как поют птицы?',
    meditationHint: 'Тяни «мммм» ровно и тихо — как ветер в листьях.',
    bg: '#1B3A1B',
    bgSoft: '#274D27',
    accent: '#7ED957',
  },
  {
    id: 'sea',
    emoji: '🌊',
    name: 'Море',
    intro: 'Мы на берегу моря. Волны дышат — и ты дыши вместе с ними.',
    meditationHint: 'Сделай вдох — и тяни «аааа», пока волна не уйдёт.',
    bg: '#0B2545',
    bgSoft: '#1B3A66',
    accent: '#5DADE2',
  },
  {
    id: 'rain',
    emoji: '🌧',
    name: 'Дождь',
    intro: 'Дождик стучит по крыше. Под него так уютно петь!',
    meditationHint: 'Тяни «оооо» мягко и спокойно — как капельки.',
    bg: '#2C3E50',
    bgSoft: '#3D556E',
    accent: '#85C1E9',
  },
  {
    id: 'night',
    emoji: '🌙',
    name: 'Ночь',
    intro: 'Тихая-тихая ночь. Только сверчки звенят в траве.',
    meditationHint: 'Тяни «нннн» очень-очень тихо, как шёпот.',
    bg: '#1A1A40',
    bgSoft: '#2B2B5A',
    accent: '#9B59B6',
  },
  {
    id: 'mountains',
    emoji: '⛰',
    name: 'Горы',
    intro: 'Мы высоко в горах. Если запеть — твой голос полетит эхом!',
    meditationHint: 'Спой «ааа» громко — и услышь, как эхо повторяет.',
    bg: '#3D3D5C',
    bgSoft: '#52527A',
    accent: '#F1C40F',
  },
];

export function getAmbient(id: string): Ambient | undefined {
  return AMBIENTS.find(a => a.id === id);
}
