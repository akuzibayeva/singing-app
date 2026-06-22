// Открытки-награды: на каждый стикер своя открытка.
// Рисуем на off-screen canvas → dataURL PNG → можно показать как Image и скачать.

export interface PostcardDef {
  stickerId: string;
  title: string;
  subtitle: string;
  emoji: string;
  gradient: [string, string];
}

export const POSTCARDS: PostcardDef[] = [
  { stickerId: 'first-lesson',   title: 'Первый росток!',    subtitle: 'Прошёл первый урок',           emoji: '🌱', gradient: ['#2ECC71', '#3498DB'] },
  { stickerId: 'all-stars',      title: 'Чемпион!',          subtitle: 'Все звёзды в уроке',           emoji: '🏆', gradient: ['#F39C12', '#E94560'] },
  { stickerId: 'streak-3',       title: 'Огонёк!',           subtitle: 'Пел 3 дня подряд',             emoji: '🔥', gradient: ['#E74C3C', '#F39C12'] },
  { stickerId: 'streak-7',       title: 'Звезда недели!',    subtitle: 'Пел 7 дней подряд',            emoji: '⭐', gradient: ['#9B59B6', '#3498DB'] },
  { stickerId: 'streak-30',      title: 'Король музыки!',    subtitle: '30 дней подряд!',              emoji: '👑', gradient: ['#FFD700', '#E94560'] },
  { stickerId: 'voice-checked',  title: 'Голос на проверке!', subtitle: 'Прошёл тест диапазона',        emoji: '🎤', gradient: ['#3498DB', '#1ABC9C'] },
  { stickerId: 'articulation-3', title: 'Языкастик!',        subtitle: 'Чисто сказал 3 скороговорки',  emoji: '👅', gradient: ['#F7B731', '#E94560'] },
  { stickerId: 'vocalise-first', title: 'Распевочка!',       subtitle: 'Прошёл первую распевку',       emoji: '🎼', gradient: ['#5DADE2', '#9B59B6'] },
  { stickerId: 'ear-streak-5',   title: 'Тонкий слух!',      subtitle: '5 правильных подряд',          emoji: '👂', gradient: ['#8E44AD', '#3498DB'] },
  { stickerId: 'ear-10',         title: 'Музыкальное ухо!',  subtitle: '10 правильных в слухе',        emoji: '🦻', gradient: ['#9B59B6', '#1ABC9C'] },
  { stickerId: 'repeat-3',       title: 'Повторюшка!',       subtitle: 'Повторил 3 ноты',              emoji: '🎤', gradient: ['#F39C12', '#9B59B6'] },
  { stickerId: 'repeat-5',       title: 'Мелодист!',         subtitle: 'Повторил 5 нот подряд',        emoji: '🎼', gradient: ['#E94560', '#FFD700'] },
  { stickerId: 'level-up',       title: 'Растущий!',         subtitle: 'Прошёл все уроки уровня',      emoji: '🚀', gradient: ['#3498DB', '#9B59B6'] },
  { stickerId: 'breathing',      title: 'Силач выдоха!',     subtitle: 'Прошёл дыхательное упражнение', emoji: '🌬', gradient: ['#1ABC9C', '#2ECC71'] },
  { stickerId: 'catch-game',     title: 'Звёздный ловец!',   subtitle: 'Поймал звёзды голосом',        emoji: '⭐', gradient: ['#F39C12', '#FFD700'] },
  { stickerId: 'studio-first',   title: 'Звукорежиссёр!',    subtitle: 'Первая запись в студии',       emoji: '🎙', gradient: ['#1ABC9C', '#3498DB'] },
  { stickerId: 'duet-parent',    title: 'Семейный дуэт!',    subtitle: 'Спел вместе со взрослым',      emoji: '👨‍👧', gradient: ['#F39C12', '#E94560'] },
  { stickerId: 'composer-first', title: 'Композитор!',       subtitle: 'Сочинил свою первую мелодию',  emoji: '🎶', gradient: ['#9B59B6', '#FFD700'] },
];

export function getPostcardForSticker(stickerId: string): PostcardDef | null {
  return POSTCARDS.find(p => p.stickerId === stickerId) ?? null;
}

// Рисуем открытку на off-screen canvas. Возвращаем base64 PNG.
// На native (где document нет) — null. Это веб-фича.
export function generatePostcardDataUrl(def: PostcardDef, name: string): string | null {
  if (typeof document === 'undefined') return null;
  const W = 800;
  const H = 500;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Фоновый градиент.
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, def.gradient[0]);
  g.addColorStop(1, def.gradient[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Полупрозрачные нотки по фону — украшение.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.font = '54px serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const decor: [number, number, string][] = [
    [60, 90, '♪'],
    [W - 110, 70, '♫'],
    [80, H - 50, '♬'],
    [W - 100, H - 60, '𝄞'],
    [W / 2 + 280, 200, '♩'],
    [W / 2 - 320, 380, '♪'],
  ];
  decor.forEach(([x, y, ch]) => ctx.fillText(ch, x, y));

  // Рамка.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(30, 30, W - 60, H - 60);

  // Emoji-награда.
  ctx.textAlign = 'center';
  ctx.font = '140px sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(def.emoji, W / 2, 180);

  // Заголовок (название достижения).
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(def.title, W / 2, 260);

  // Имя ребёнка — крупно.
  ctx.font = 'bold 76px sans-serif';
  ctx.fillText(name || 'Друг', W / 2, 350);

  // Подзаголовок (что именно сделано).
  ctx.font = '26px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(def.subtitle, W / 2, 405);

  // Дата + подпись.
  const date = new Date().toLocaleDateString('ru-RU');
  ctx.font = '22px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(`Музыкальный друг · ${date}`, W / 2, 450);

  return canvas.toDataURL('image/png');
}

export function downloadPostcard(dataUrl: string, filename: string): void {
  if (typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}
