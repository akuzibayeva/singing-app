// Фаза 3.2 README — знакомство с жанрами. 4 «мира», в каждом 2–3 песни из
// существующего каталога songs.ts. Карта приключений НЕ ломается: жанры —
// отдельный экран /genres со своей навигацией, параллельный «вход по
// настроению» рядом с прогрессией островов.

import type { Song } from './songs';
import { SONGS } from './songs';

export type GenreId = 'pop' | 'jazz' | 'folk' | 'classical';

export interface Genre {
  id: GenreId;
  emoji: string;
  name: string;
  // Краткое описание стиля для ребёнка (1–2 предложения, тёплый тон).
  description: string;
  // Реплика маскота при заходе в мир.
  intro: string;
  // Цветовая тема — фон карточки и активного экрана.
  bg: string;
  bgSoft: string;
  accent: string;
  // ID песен из SONGS, попадающие в этот жанр. Если песни нет в каталоге —
  // пустой массив (показываем «скоро здесь будут песни»).
  songIds: string[];
  // ID шляпы из shop.ts — подарок при первом посещении мира.
  freebieHatId: string;
  // Стикер за первое посещение жанра.
  stickerId: string;
}

export const GENRES: Genre[] = [
  {
    id: 'pop',
    emoji: '🎵',
    name: 'Поп-город',
    description:
      'Простые мелодии с чётким ритмом. Самые узнаваемые детские хиты.',
    intro: 'Это Поп-город! Здесь все песни простые и весёлые — каждый знает.',
    bg: '#E94560',
    bgSoft: '#F47B8E',
    accent: '#FFD700',
    songIds: ['twinkle', 'mary', 'happy-birthday'],
    freebieHatId: 'hat-pop',
    stickerId: 'genre-pop',
  },
  {
    id: 'jazz',
    emoji: '🎷',
    name: 'Джаз-остров',
    description:
      'Свободнее обычного — можно петь как хочешь. Главное — настроение!',
    intro: 'А это Джаз-остров! Здесь нет «правильно» — пой как чувствуешь.',
    bg: '#7D3C98',
    bgSoft: '#9B59B6',
    accent: '#F7DC6F',
    // В каталоге пока нет джазовых песен — отправляем в compose и free-play
    // для импровизации, и в do-re-mi как «джазовый разогрев».
    songIds: ['do-re-mi'],
    freebieHatId: 'hat-jazz',
    stickerId: 'genre-jazz',
  },
  {
    id: 'folk',
    emoji: '🏔',
    name: 'Народная деревня',
    description:
      'Песни наших бабушек и дедушек. Узбекские, русские и со всего мира.',
    intro: 'Тут — Народная деревня. Песни, которые поют уже сотни лет!',
    bg: '#1B4332',
    bgSoft: '#2D6A4F',
    accent: '#FFD166',
    songIds: ['chizhik', 'brother-john', 'lullaby'],
    freebieHatId: 'hat-folk',
    stickerId: 'genre-folk',
  },
  {
    id: 'classical',
    emoji: '🎻',
    name: 'Классический замок',
    description:
      'Песни, которые писали великие композиторы. Учимся петь красиво!',
    intro: 'Добро пожаловать в Классический замок. Тут поют чисто и плавно.',
    bg: '#2C3E50',
    bgSoft: '#3D556E',
    accent: '#D7BDE2',
    songIds: ['do-re-mi', 'brother-john-duet'],
    freebieHatId: 'hat-classic',
    stickerId: 'genre-classical',
  },
];

export function getGenre(id: string): Genre | undefined {
  return GENRES.find(g => g.id === id);
}

// Подбираем подходящие песни жанра по id. Если песня по какой-то причине
// исчезла из каталога — она просто пропускается.
export function getGenreSongs(id: GenreId): Song[] {
  const g = getGenre(id);
  if (!g) return [];
  return g.songIds
    .map(sid => SONGS.find(s => s.id === sid))
    .filter((s): s is Song => !!s);
}
