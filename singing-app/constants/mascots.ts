// Один центральный реестр маскотов. Изменения здесь автоматически
// подхватываются Mascot-компонентом, экраном выбора и голосом.

export type MascotType = 'fox' | 'dragon' | 'cat' | 'unicorn' | 'robot';

export type MascotStage = 0 | 1 | 2;

export interface MascotCharacter {
  id: MascotType;
  name: string;
  description: string;
  // Эмодзи по стадиям: 0 — детёныш, 1 — подросток, 2 — взрослый.
  stages: [string, string, string];
  // Дефолтные параметры TTS (Web Speech API). Низкий pitch = бас, высокий = писк.
  voice: { pitch: number; rate: number };
  praises: string[];
  // Короткие фразы по случаю
  greetings: string[];
  // Уникальный эмодзи для эффекта пения
  noteEmoji: string;
  // Главный цвет (для рамок, фонов карточки)
  color: string;
}

export const MASCOTS: MascotCharacter[] = [
  {
    id: 'fox',
    name: 'Лисёнок',
    description: 'Хитрый и весёлый, любит петь со всеми',
    stages: ['🦊', '🦊', '🌟'],
    voice: { pitch: 1.25, rate: 0.95 },
    praises: [
      'Молодец!',
      'Супер!',
      'Так держать!',
      'Здорово, лисёнок гордится!',
      'Чудесно!',
    ],
    greetings: ['Привет, друг!', 'Готов спеть со мной?'],
    noteEmoji: '🎵',
    color: '#F39C12',
  },
  {
    id: 'dragon',
    name: 'Дракончик',
    description: 'Огненный и сильный — учит петь мощно',
    stages: ['🥚', '🐲', '🐉'],
    voice: { pitch: 0.75, rate: 0.95 },
    praises: [
      'Огонь! 🔥',
      'Сильно!',
      'Жжёшь!',
      'Мощь! 💪',
      'Дракон гордится тобой!',
    ],
    greetings: ['Рр-р, привет!', 'Давай зажжём?'],
    noteEmoji: '🔥',
    color: '#E94560',
  },
  {
    id: 'cat',
    name: 'Котёнок',
    description: 'Мягкий и пушистый, мурлычет мелодии',
    stages: ['🐾', '🐱', '😸'],
    voice: { pitch: 1.5, rate: 1.0 },
    praises: [
      'Мурр-р, молодец!',
      'Какой ты пушистик!',
      'Лапки в воздух! 🐾',
      'Мяу-классно!',
      'Чудесно!',
    ],
    greetings: ['Мяу! Привет!', 'Мур-р, споём?'],
    noteEmoji: '🐾',
    color: '#9B59B6',
  },
  {
    id: 'unicorn',
    name: 'Единорог',
    description: 'Мечтательный, поёт волшебные песни',
    stages: ['🐴', '🦄', '🌈'],
    voice: { pitch: 1.7, rate: 0.92 },
    praises: [
      'Волшебно! ✨',
      'Сияешь как радуга!',
      'Чудо!',
      'Магия! 🌈',
      'Так красиво!',
    ],
    greetings: ['Привет, чудо!', 'Споём волшебную?'],
    noteEmoji: '✨',
    color: '#3498DB',
  },
  {
    id: 'robot',
    name: 'Робот',
    description: 'Чёткий и точный, считает каждую ноту',
    stages: ['🔋', '🤖', '🦾'],
    voice: { pitch: 0.9, rate: 1.1 },
    praises: [
      'Обработка завершена. Отлично!',
      'Системы: восторг!',
      'Результат: 100%',
      'Идеально!',
      'Сигнал чистый. Класс!',
    ],
    greetings: ['Зззт. Привет!', 'Запускаем пение?'],
    noteEmoji: '🔊',
    color: '#1ABC9C',
  },
];

export const DEFAULT_MASCOT: MascotType = 'fox';

export function getMascot(id: MascotType | null | undefined): MascotCharacter {
  return MASCOTS.find(m => m.id === id) ?? MASCOTS[0];
}

// Стадия роста по streak (дней подряд). Roadmap: 3 стадии для MVP.
// 0–2 дней — детёныш, 3–9 — подросток, 10+ — взрослый.
export function mascotStage(streakDays: number): MascotStage {
  if (streakDays >= 10) return 2;
  if (streakDays >= 3) return 1;
  return 0;
}

export function randomPraiseFor(id: MascotType | null | undefined): string {
  const m = getMascot(id);
  return m.praises[Math.floor(Math.random() * m.praises.length)];
}
