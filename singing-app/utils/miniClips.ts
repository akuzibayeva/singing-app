// Фаза 6.2 README — мини-клипы. Принимает аудиозапись из студии + тему +
// субтитры → рендерит PNG-карточку 800×500. На вебе только (Canvas API).
// Это не «видео» в строгом смысле, а статичный постер для аудио — компромисс,
// который не требует ffmpeg/canvas-stream-recording и работает без зависимостей.

export type MiniClipTheme = 'concert' | 'nature' | 'space';

interface ThemeStyle {
  id: MiniClipTheme;
  name: string;
  emoji: string;
  gradient: [string, string];
  decorations: string[]; // эмодзи для фона
  textColor: string;
  subtitleColor: string;
}

export const MINI_CLIP_THEMES: ThemeStyle[] = [
  {
    id: 'concert',
    name: 'Концерт',
    emoji: '🎤',
    gradient: ['#1B0F2E', '#7A0F1E'],
    decorations: ['⭐', '✨', '🎉', '🌟', '🎤'],
    textColor: '#FFEC8B',
    subtitleColor: '#FFFFFFCC',
  },
  {
    id: 'nature',
    name: 'Природа',
    emoji: '🌲',
    gradient: ['#1B4332', '#52B788'],
    decorations: ['🌲', '🌸', '🦋', '🌿', '🌳'],
    textColor: '#FFFFFF',
    subtitleColor: '#FFFFFFDD',
  },
  {
    id: 'space',
    name: 'Космос',
    emoji: '🚀',
    gradient: ['#0B0529', '#1A0F4D'],
    decorations: ['⭐', '🌟', '💫', '🪐', '🚀'],
    textColor: '#FFFFFF',
    subtitleColor: '#FFFFFFCC',
  },
];

export function getMiniClipTheme(id: string): ThemeStyle | undefined {
  return MINI_CLIP_THEMES.find(t => t.id === id);
}

export interface MiniClipParams {
  theme: MiniClipTheme;
  childName: string;
  songTitle?: string;
  // Длительность аудио — для подписи «0:12».
  durationMs: number;
  // Опциональный текст-субтитр (одна строка лирики или девиз).
  subtitle?: string;
}

export function generateMiniClipDataUrl(params: MiniClipParams): string | null {
  if (typeof document === 'undefined') return null;
  const theme = getMiniClipTheme(params.theme);
  if (!theme) return null;

  const W = 800;
  const H = 500;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Фоновый градиент.
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, theme.gradient[0]);
  g.addColorStop(1, theme.gradient[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Декоративные эмодзи по фону. Псевдо-случайно, но детерминированно
  // относительно theme — чтобы карточки одной темы выглядели одинаково.
  ctx.font = '48px serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  const seed = theme.decorations.length;
  for (let i = 0; i < 12; i++) {
    const x = ((i * 137) % (W - 80)) + 40;
    const y = ((i * 71 + seed * 23) % (H - 100)) + 50;
    const ch = theme.decorations[i % theme.decorations.length];
    ctx.fillText(ch, x, y);
  }

  // Рамка.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, W - 56, H - 56);

  // Большой emoji темы.
  ctx.textAlign = 'center';
  ctx.font = '130px sans-serif';
  ctx.fillStyle = theme.textColor;
  ctx.fillText(theme.emoji, W / 2, 160);

  // Название песни (если есть).
  if (params.songTitle) {
    ctx.font = 'bold 38px sans-serif';
    ctx.fillStyle = theme.textColor;
    ctx.fillText(params.songTitle, W / 2, 235);
  }

  // Имя ребёнка.
  ctx.font = 'bold 60px sans-serif';
  ctx.fillStyle = theme.textColor;
  ctx.fillText(params.childName || 'Музыкант', W / 2, 310);

  // Субтитр-фраза.
  if (params.subtitle) {
    ctx.font = '24px sans-serif';
    ctx.fillStyle = theme.subtitleColor;
    ctx.fillText(`«${params.subtitle}»`, W / 2, 365);
  }

  // Низ: «значок» аудио + длительность.
  const seconds = Math.round(params.durationMs / 1000);
  const mm = Math.floor(seconds / 60);
  const ss = String(seconds % 60).padStart(2, '0');
  ctx.font = '24px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(`♫  ${mm}:${ss}`, W / 2, 415);

  // Подпись с датой.
  const date = new Date().toLocaleDateString('ru-RU');
  ctx.font = '18px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(`Музыкальный друг · ${date}`, W / 2, 455);

  return canvas.toDataURL('image/png');
}

export function downloadMiniClip(dataUrl: string, filename: string): void {
  if (typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}
