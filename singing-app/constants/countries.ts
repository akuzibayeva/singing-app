// Фаза 9.3 README — путешествие по странам. Каждая «страна» = флаг, факт,
// короткая мелодия из 4–6 нот в детском диапазоне (C4–C5). Лирика — упрощённый
// слог под каждую ноту, чтобы ребёнок мог пропеть.

export interface CountryNote {
  midi: number;
  lyric: string;
}

export interface Country {
  id: string;
  flag: string;
  name: string;
  // Куда «прилетает» маскот — короткая локация.
  city: string;
  // 1–2 предложения для маскота.
  fact: string;
  // Песня. Названия слогов выбраны так, чтобы их легко было пропеть,
  // даже не зная оригинал.
  songTitle: string;
  notes: CountryNote[];
  // Стикер-флаг, выдаётся при первом «посещении».
  stickerId: string;
}

export const COUNTRIES: Country[] = [
  {
    id: 'uz',
    flag: '🇺🇿',
    name: 'Узбекистан',
    city: 'Ташкент',
    fact: 'Узбекистан — родина дутара и думбры. Слушай, как поёт колыбельная «Алла».',
    songTitle: 'Алла (фрагмент)',
    notes: [
      { midi: 67, lyric: 'Ал' },
      { midi: 65, lyric: 'ла' },
      { midi: 64, lyric: 'ал' },
      { midi: 62, lyric: 'ла' },
      { midi: 60, lyric: 'спи' },
    ],
    stickerId: 'flag-uz',
  },
  {
    id: 'ru',
    flag: '🇷🇺',
    name: 'Россия',
    city: 'Москва',
    fact: 'В России поют «Калинку» — это весёлый народный танец.',
    songTitle: 'Калинка (мотив)',
    notes: [
      { midi: 64, lyric: 'Ка' },
      { midi: 64, lyric: 'лин' },
      { midi: 64, lyric: 'ка' },
      { midi: 67, lyric: 'мо' },
      { midi: 65, lyric: 'я' },
    ],
    stickerId: 'flag-ru',
  },
  {
    id: 'fr',
    flag: '🇫🇷',
    name: 'Франция',
    city: 'Париж',
    fact: 'Французские дети поют «Frère Jacques» — про брата, который спит.',
    songTitle: 'Frère Jacques',
    notes: [
      { midi: 60, lyric: 'Frè' },
      { midi: 62, lyric: 're' },
      { midi: 64, lyric: 'Jac' },
      { midi: 60, lyric: 'ques' },
    ],
    stickerId: 'flag-fr',
  },
  {
    id: 'jp',
    flag: '🇯🇵',
    name: 'Япония',
    city: 'Токио',
    fact: 'В Японии есть песня «Сакура» — про цветение вишни весной.',
    songTitle: 'Сакура (мотив)',
    notes: [
      { midi: 64, lyric: 'Са' },
      { midi: 64, lyric: 'ку' },
      { midi: 65, lyric: 'ра' },
      { midi: 64, lyric: 'са' },
      { midi: 62, lyric: 'ку' },
      { midi: 60, lyric: 'ра' },
    ],
    stickerId: 'flag-jp',
  },
  {
    id: 'br',
    flag: '🇧🇷',
    name: 'Бразилия',
    city: 'Рио',
    fact: 'В Бразилии все танцуют самбу. Ритм очень весёлый!',
    songTitle: 'Самба-мотив',
    notes: [
      { midi: 67, lyric: 'Сам' },
      { midi: 64, lyric: 'ба' },
      { midi: 67, lyric: 'ла' },
      { midi: 64, lyric: 'ла' },
      { midi: 60, lyric: 'хей' },
    ],
    stickerId: 'flag-br',
  },
  {
    id: 'us',
    flag: '🇺🇸',
    name: 'Англоязычные',
    city: 'Нью-Йорк',
    fact: 'Дети по всему миру поют «Twinkle Twinkle» — про маленькую звёздочку.',
    songTitle: 'Twinkle Twinkle',
    notes: [
      { midi: 60, lyric: 'Twin' },
      { midi: 60, lyric: 'kle' },
      { midi: 67, lyric: 'twin' },
      { midi: 67, lyric: 'kle' },
      { midi: 69, lyric: 'lit' },
      { midi: 69, lyric: 'tle' },
      { midi: 67, lyric: 'star' },
    ],
    stickerId: 'flag-us',
  },
];

export function getCountry(id: string): Country | undefined {
  return COUNTRIES.find(c => c.id === id);
}
