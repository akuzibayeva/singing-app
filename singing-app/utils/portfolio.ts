// Фаза 6.3 README — портфолио юного певца. Рендерим красивую страницу
// 1080×1350 (формат для шаринга) на off-screen canvas: имя, уровень, звёзды,
// стикеры, список выученных. Без html2canvas — только Canvas API.

import { STICKERS } from '@/constants/stickers';
import { getMascot } from '@/constants/mascots';
import type { UserProfile } from '@/hooks/useUserProfile';

export interface PortfolioParams {
  profile: UserProfile;
  // Месяцев с первого захода — считается родителем извне (lastPracticeDate
  // не годится, потому что это последний день). Если undefined — берём 1.
  monthsActive?: number;
}

const W = 1080;
const H = 1350;

export function generatePortfolioDataUrl(params: PortfolioParams): string | null {
  if (typeof document === 'undefined') return null;
  const { profile } = params;
  const months = Math.max(1, params.monthsActive ?? 1);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Фон — глубокий градиент.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1B1238');
  bg.addColorStop(1, '#3D1B5C');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Декоративные нотки.
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.font = '70px serif';
  ctx.textAlign = 'left';
  const decor: [number, number, string][] = [
    [70, 130, '♪'],
    [W - 140, 100, '♫'],
    [80, H - 90, '♬'],
    [W - 120, H - 90, '𝄞'],
    [W / 2 - 360, 320, '♩'],
    [W / 2 + 320, 600, '♪'],
  ];
  decor.forEach(([x, y, ch]) => ctx.fillText(ch, x, y));

  // Внешняя рамка.
  ctx.strokeStyle = 'rgba(255,215,0,0.6)';
  ctx.lineWidth = 6;
  ctx.strokeRect(40, 40, W - 80, H - 80);

  // Заголовок.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFD700';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('★ ПОРТФОЛИО ЮНОГО ПЕВЦА ★', W / 2, 120);

  // Большой emoji маскота.
  const mascot = getMascot(profile.mascotType);
  const stage = profile.streakDays >= 14 ? 2 : profile.streakDays >= 7 ? 1 : 0;
  const mascotEmoji = mascot.stages[stage as 0 | 1 | 2];
  ctx.font = '220px sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(mascotEmoji, W / 2, 340);

  // Имя ребёнка.
  ctx.font = 'bold 92px sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(profile.name || 'Музыкант', W / 2, 450);

  // Уровень + друг-маскот.
  ctx.font = '32px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(
    `Уровень ${profile.level} · поёт ${months} ${pluralMonths(months)}`,
    W / 2,
    500,
  );
  ctx.fillText(`Друг — ${mascot.name}`, W / 2, 542);

  // Статистика — 3 «карточки».
  const totalNotes = profile.stats.notesAttempted;
  const hitRate = totalNotes > 0 ? Math.round((profile.stats.notesHit / totalNotes) * 100) : 0;
  drawStatCard(ctx, W / 2 - 330, 600, `${profile.totalStars}`, '⭐ звёзд');
  drawStatCard(ctx, W / 2 - 100, 600, `${profile.streakDays}`, '🔥 дней');
  drawStatCard(ctx, W / 2 + 130, 600, `${hitRate}%`, '🎯 точность');

  // Стикеры — топ-10 заработанных.
  const earned = STICKERS.filter(s => profile.stickers.includes(s.id)).slice(0, 10);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = '#FFD700';
  ctx.fillText(`Достижения · ${profile.stickers.length}/${STICKERS.length}`, W / 2, 830);

  if (earned.length > 0) {
    const cols = 5;
    const cellW = 130;
    const startX = W / 2 - (cols * cellW) / 2 + cellW / 2;
    ctx.font = '64px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    earned.forEach((s, i) => {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const x = startX + col * cellW;
      const y = 920 + row * 110;
      ctx.fillText(s.emoji, x, y);
    });
  } else {
    ctx.font = '24px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('Скоро здесь появятся первые стикеры!', W / 2, 920);
  }

  // Выученные песни — список (по count).
  const lessons = profile.lessonsCompleted.length;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = '#FFD700';
  ctx.fillText(`Уроков пройдено: ${lessons}`, W / 2, H - 220);

  // Подпись внизу.
  const date = new Date().toLocaleDateString('ru-RU');
  ctx.font = 'italic 22px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText(`Музыкальный друг · ${date}`, W / 2, H - 80);

  return canvas.toDataURL('image/png');
}

function drawStatCard(ctx: CanvasRenderingContext2D, x: number, y: number, value: string, label: string) {
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeStyle = 'rgba(255,215,0,0.5)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, 200, 130, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = 'bold 50px sans-serif';
  ctx.fillText(value, x + 100, y + 70);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(label, x + 100, y + 105);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pluralMonths(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'месяц';
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return 'месяца';
  return 'месяцев';
}

export function downloadPortfolio(dataUrl: string, filename: string): void {
  if (typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}
