export interface Sticker {
  id: string;
  emoji: string;
  name: string;
  description: string;
}

export const STICKERS: Sticker[] = [
  { id: 'first-lesson',  emoji: '🌱', name: 'Первый росток',   description: 'Прошёл первый урок' },
  { id: 'all-stars',     emoji: '🏆', name: 'Чемпион',          description: 'Получил 3 звезды в уроке' },
  { id: 'streak-3',      emoji: '🔥', name: 'Огонёк',           description: '3 дня подряд' },
  { id: 'streak-7',      emoji: '⭐', name: 'Звезда недели',    description: '7 дней подряд' },
  { id: 'streak-30',     emoji: '👑', name: 'Король музыки',    description: '30 дней подряд' },
  { id: 'repeat-3',      emoji: '🎤', name: 'Повторюшка',       description: 'Повторил 3 ноты' },
  { id: 'repeat-5',      emoji: '🎼', name: 'Мелодист',         description: 'Повторил 5 нот подряд' },
  { id: 'level-up',      emoji: '🚀', name: 'Растущий',         description: 'Прошёл все уроки уровня' },
  { id: 'voice-checked', emoji: '🎤', name: 'Голос на проверке', description: 'Прошёл тест диапазона' },
  { id: 'articulation-3', emoji: '👅', name: 'Языкастик',         description: 'Чисто сказал 3 скороговорки' },
  { id: 'vocalise-first', emoji: '🎼', name: 'Распевочка',         description: 'Прошёл первую распевку' },
  { id: 'ear-streak-5',   emoji: '👂', name: 'Тонкий слух',       description: '5 угаданных подряд' },
  { id: 'ear-10',         emoji: '🦻', name: 'Музыкальное ухо',   description: '10 правильных ответов в слухе' },
  { id: 'studio-first',   emoji: '🎙', name: 'Звукорежиссёр',     description: 'Первая запись в студии' },
  { id: 'duet-parent',    emoji: '👨‍👧', name: 'Дуэт с родителем',  description: 'Спел с записью взрослого' },
  { id: 'composer-first', emoji: '🎶', name: 'Композитор',         description: 'Сочинил свою мелодию' },
  { id: 'patterns-first', emoji: '🌊', name: 'Мастер переходов',    description: 'Прошёл все три паттерна' },
  { id: 'long-5sec',      emoji: '🫁', name: 'Дыхание дракона',    description: 'Удержал ноту 5 секунд' },
  { id: 'long-10sec',     emoji: '🐉', name: 'Огнедышащий дракон', description: 'Удержал ноту 10 секунд' },
  { id: 'emotions-first', emoji: '🎭', name: 'Артист эмоций',      description: 'Спел во всех 4 настроениях' },
  { id: 'vibrato-first',  emoji: '〰', name: 'Качаем голосом',     description: 'Получилось вибрато' },
  { id: 'harmony-first',  emoji: '🌈', name: 'Гармония',           description: 'Спел в два голоса' },
  { id: 'sight-singing-first', emoji: '📜', name: 'Читаю с листа', description: 'Спел по нотам со стана' },
  // Сезонные (Фаза 5.1) — каждый открывается только в свой период.
  { id: 'season-winter',     emoji: '❄️',  name: 'Зимний певец',     description: 'Пел в зимний сезон' },
  { id: 'season-spring',     emoji: '🌸', name: 'Весенний голосок',  description: 'Пел весной' },
  { id: 'season-summer',     emoji: '☀',  name: 'Летнее солнышко',   description: 'Пел летом' },
  { id: 'season-autumn',     emoji: '🍂', name: 'Осенний листочек',  description: 'Пел осенью' },
  { id: 'season-newyear',    emoji: '🎄', name: 'Ёлочка',            description: 'Пел в новогодние дни' },
  { id: 'season-navruz',     emoji: '🌷', name: 'Навруз',            description: 'Пел в Навруз' },
  { id: 'season-mothersday', emoji: '💐', name: 'Для мамы',          description: 'Пел в 8 марта' },
  // Флаги стран (Фаза 9.3)
  { id: 'flag-uz', emoji: '🇺🇿', name: 'Узбекистан',  description: 'Спел узбекскую мелодию' },
  { id: 'flag-ru', emoji: '🇷🇺', name: 'Россия',      description: 'Спел русскую мелодию' },
  { id: 'flag-fr', emoji: '🇫🇷', name: 'Франция',     description: 'Спел французскую мелодию' },
  { id: 'flag-jp', emoji: '🇯🇵', name: 'Япония',      description: 'Спел японскую мелодию' },
  { id: 'flag-br', emoji: '🇧🇷', name: 'Бразилия',    description: 'Спел бразильскую мелодию' },
  { id: 'flag-us', emoji: '🇺🇸', name: 'Англоязычные',description: 'Спел Twinkle Twinkle' },
  { id: 'world-explorer', emoji: '🗺',  name: 'Музыкальный путешественник', description: 'Побывал во всех странах' },
  // Сюжет и сказки (Фаза 9.1, 9.2)
  { id: 'story-complete', emoji: '🏠',  name: 'Маскот дома',         description: 'Прошёл всю историю — 7 островов' },
  { id: 'tale-first',     emoji: '📖',  name: 'Первая сказка',       description: 'Прошёл сказку с пением' },
  { id: 'tale-all',       emoji: '📚',  name: 'Все сказки',          description: 'Прошёл все сказки' },
  // Энциклопедия инструментов (Фаза 3.3)
  { id: 'instrument-first', emoji: '🎵',  name: 'Знакомство со звуком', description: 'Послушал первый инструмент' },
  { id: 'instrument-all',   emoji: '🎼',  name: 'Знаток инструментов',  description: 'Послушал все инструменты' },
  // Звуки природы и медитация (Фаза 3.4)
  { id: 'meditation-first', emoji: '🧘',  name: 'Маленький йог',        description: 'Прошёл первую медитацию' },
  // Жанры (Фаза 3.2)
  { id: 'genre-pop',       emoji: '🎵',  name: 'Поп-звезда',           description: 'Побывал в Поп-городе' },
  { id: 'genre-jazz',      emoji: '🎷',  name: 'Джазмен',              description: 'Побывал на Джаз-острове' },
  { id: 'genre-folk',      emoji: '🌾',  name: 'Народный голос',        description: 'Побывал в Народной деревне' },
  { id: 'genre-classical', emoji: '🎻',  name: 'Маэстро',              description: 'Побывал в Классическом замке' },
  { id: 'genre-all',       emoji: '🌍',  name: 'Музыкальный мир',      description: 'Открыл все 4 жанра' },
  // Специальные режимы (Фаза 7)
  { id: 'concert-first',   emoji: '🎤',  name: 'На сцене',             description: 'Дал первый концерт' },
  { id: 'duel-first',      emoji: '🤝',  name: 'Друзья',               description: 'Сыграл с другом в дуэли' },
  // Семейная группа (Фаза 4)
  { id: 'family-first',    emoji: '👨‍👩‍👧', name: 'Семья рядом',         description: 'Добавил первого родственника' },
  { id: 'family-wall',     emoji: '⭐',  name: 'На стене славы',       description: 'Показал семье первую запись' },
  { id: 'family-reaction', emoji: '👏',  name: 'Аплодисменты',         description: 'Получил первую реакцию от семьи' },
  { id: 'family-challenge', emoji: '🏆', name: 'Соперник семьи',        description: 'Спел вызов с родственником' },
  { id: 'family-choir',    emoji: '🎼',  name: 'Семейный хор',          description: 'Записал хор всей семьёй' },
  // Видео и портфолио (Фаза 6)
  { id: 'video-first',     emoji: '🎬',  name: 'Кинозвезда',           description: 'Записал первое видео-выступление' },
  { id: 'miniclip-first',  emoji: '🖼',  name: 'Дизайнер клипов',      description: 'Сделал мини-клип в студии' },
  { id: 'portfolio-first', emoji: '📔',  name: 'Своё портфолио',       description: 'Открыл свою артистическую страничку' },
];

export function getSticker(id: string): Sticker | undefined {
  return STICKERS.find(s => s.id === id);
}

export const PRAISE_PHRASES = [
  'Молодец!',
  'Супер!',
  'Отлично!',
  'Здорово!',
  'Вот это голос!',
  'Так держать!',
  'Чудесно!',
];

export function randomPraise(): string {
  return PRAISE_PHRASES[Math.floor(Math.random() * PRAISE_PHRASES.length)];
}
