// Фаза 6.1 README — рамки для видеозаписи. Без графики: каждая рамка — это
// градиент по краям + декоративные эмодзи в углах. Накладывается поверх
// <video> через CSS pointer-events:none, не мешая записи самого потока с
// камеры (рамка остаётся декорацией preview, не вшивается в файл — это
// упрощение MVP, чтобы не делать canvas-pipeline).

export interface VideoFrame {
  id: string;
  emoji: string;
  name: string;
  // CSS-цвета для линейного градиента рамки (внешний → внутренний край).
  borderOuter: string;
  borderInner: string;
  // Эмодзи-декорации, размещаются в углах.
  decorations: string[];
}

export const VIDEO_FRAMES: VideoFrame[] = [
  {
    id: 'star',
    emoji: '⭐',
    name: 'Звезда',
    borderOuter: '#FFD700',
    borderInner: '#FFEC8B',
    decorations: ['⭐', '🌟', '✨', '⭐'],
  },
  {
    id: 'princess',
    emoji: '👑',
    name: 'Принцесса',
    borderOuter: '#E94560',
    borderInner: '#F47B8E',
    decorations: ['👑', '💖', '🌸', '👑'],
  },
  {
    id: 'rock',
    emoji: '🤘',
    name: 'Рок-звезда',
    borderOuter: '#1B1B1B',
    borderInner: '#7A0F1E',
    decorations: ['🎸', '🤘', '🔥', '🎸'],
  },
  {
    id: 'forest',
    emoji: '🌲',
    name: 'Сказочный лес',
    borderOuter: '#1B4332',
    borderInner: '#52B788',
    decorations: ['🌲', '🌸', '🦋', '🌳'],
  },
];

export function getVideoFrame(id: string): VideoFrame | undefined {
  return VIDEO_FRAMES.find(f => f.id === id);
}
