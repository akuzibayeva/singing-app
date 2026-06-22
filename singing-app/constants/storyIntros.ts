import type { MascotEmotion } from '@/components/Mascot';

// Фаза 3.1 README — мини-истории перед уроками. Не видео, а покадровая
// CSS-анимация: фон + эмодзи-декорации + маскот + текст. По 3 кадра на сюжет,
// общая длительность ~10 секунд. Кнопка «Пропустить» всегда доступна.

export interface IntroFrame {
  // Цвет фона (градиент собирается из bg → bgSoft).
  bg: string;
  bgSoft: string;
  // Декоративные эмодзи поверх фона. Раскидываются по случайным позициям
  // компонентом — это даёт «сцену» без рисования спрайтов.
  decorations: string[];
  mascotEmotion: MascotEmotion;
  // Текст, который маскот «говорит» этим кадром (TTS + субтитры).
  text: string;
  durationMs: number;
}

export interface StoryIntro {
  id: string;
  // Заголовок последнего кадра — мотивирующая фраза + переход к делу.
  ctaText: string;
  frames: IntroFrame[];
}

// Ключи привязаны к экранам уроков. Если экран не находит свой ID — интро
// просто не показывается, и StoryIntro мгновенно делает onDone().
export const STORY_INTROS: Record<string, StoryIntro> = {
  lesson: {
    id: 'lesson',
    ctaText: 'Поехали к нотам!',
    frames: [
      {
        bg: '#2C3E50',
        bgSoft: '#3D556E',
        decorations: ['🎼', '🎵', '🎶', '🎹', '✨'],
        mascotEmotion: 'idle',
        text: 'Маскот пришёл в музыкальную школу. Тут живут ноты-друзья!',
        durationMs: 3500,
      },
      {
        bg: '#1B4332',
        bgSoft: '#2D6A4F',
        decorations: ['🌱', '🌿', '🌸', '🌺', '⭐'],
        mascotEmotion: 'happy',
        text: 'Каждая нота — свой характер. До низкая, Соль повыше...',
        durationMs: 3500,
      },
      {
        bg: '#7D3C98',
        bgSoft: '#9B59B6',
        decorations: ['🎤', '🎶', '✨', '🌟'],
        mascotEmotion: 'singing',
        text: 'Давай познакомимся с ними по очереди!',
        durationMs: 3000,
      },
    ],
  },
  'repeat-game': {
    id: 'repeat-game',
    ctaText: 'Слушаем!',
    frames: [
      {
        bg: '#1B3A1B',
        bgSoft: '#274D27',
        decorations: ['🌲', '🌳', '🍃', '🌿'],
        mascotEmotion: 'idle',
        text: 'Маскот идёт по лесу и слышит... эхо?',
        durationMs: 3000,
      },
      {
        bg: '#0B4F6C',
        bgSoft: '#1B6680',
        decorations: ['🎵', '🎶', '✨', '👂'],
        mascotEmotion: 'happy',
        text: 'Это волшебное эхо! Оно поёт ноты — а ты повторяй за ним.',
        durationMs: 3500,
      },
      {
        bg: '#9B59B6',
        bgSoft: '#B583CC',
        decorations: ['🎤', '⭐', '🎶'],
        mascotEmotion: 'singing',
        text: 'Слушай внимательно — и повторяй точь-в-точь!',
        durationMs: 3000,
      },
    ],
  },
  'catch-game': {
    id: 'catch-game',
    ctaText: 'Лови звёзды!',
    frames: [
      {
        bg: '#1A1A40',
        bgSoft: '#2B2B5A',
        decorations: ['⭐', '🌟', '✨', '💫'],
        mascotEmotion: 'idle',
        text: 'Ночь. С неба падают звёзды — но не на землю...',
        durationMs: 3000,
      },
      {
        bg: '#F39C12',
        bgSoft: '#F5B041',
        decorations: ['⭐', '🎵', '✨', '🌠'],
        mascotEmotion: 'cheering',
        text: 'Их можно поймать ГОЛОСОМ! Спой высоко — звезда взлетит.',
        durationMs: 3500,
      },
      {
        bg: '#E74C3C',
        bgSoft: '#EC7063',
        decorations: ['⭐', '🎤', '🌟'],
        mascotEmotion: 'happy',
        text: 'Помоги маскоту собрать звёздную коллекцию!',
        durationMs: 3000,
      },
    ],
  },
  breathing: {
    id: 'breathing',
    ctaText: 'Делаем глубокий вдох!',
    frames: [
      {
        bg: '#B8651F',
        bgSoft: '#D67E2F',
        decorations: ['🎂', '🕯', '🎉', '✨'],
        mascotEmotion: 'happy',
        text: 'У маскота день рождения! На торте — много свечей.',
        durationMs: 3000,
      },
      {
        bg: '#1ABC9C',
        bgSoft: '#48C9B0',
        decorations: ['🌬', '💨', '🕯', '✨'],
        mascotEmotion: 'cheering',
        text: 'Чтобы задуть их все — нужен сильный, ровный выдох.',
        durationMs: 3500,
      },
      {
        bg: '#3498DB',
        bgSoft: '#5DADE2',
        decorations: ['🎈', '🌬', '✨'],
        mascotEmotion: 'singing',
        text: 'Тренируем дыхание — и потом голос будет крепким!',
        durationMs: 3000,
      },
    ],
  },
  vocalises: {
    id: 'vocalises',
    ctaText: 'Готовимся к концерту!',
    frames: [
      {
        bg: '#7D3C98',
        bgSoft: '#9B59B6',
        decorations: ['🎤', '🎭', '🎬', '✨'],
        mascotEmotion: 'idle',
        text: 'У маскота скоро концерт. Но сначала — разогрев голоса.',
        durationMs: 3000,
      },
      {
        bg: '#5DADE2',
        bgSoft: '#85C1E9',
        decorations: ['🎵', '🎶', '✨'],
        mascotEmotion: 'singing',
        text: 'Распевки — ма-мэ-ми-мо-му. Это как зарядка для голоса.',
        durationMs: 3500,
      },
      {
        bg: '#F1C40F',
        bgSoft: '#F7DC6F',
        decorations: ['🎤', '⭐', '🎶'],
        mascotEmotion: 'cheering',
        text: 'Повтори за мной — и ты тоже разогреешь голосок!',
        durationMs: 3000,
      },
    ],
  },
};

export function getStoryIntro(id: string): StoryIntro | undefined {
  return STORY_INTROS[id];
}
