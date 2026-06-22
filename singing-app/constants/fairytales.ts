// Фаза 9.2 README — музыкальные сказки. Каждая = массив страниц. Часть
// страниц — пение (массив midi+lyric), которое ребёнок должен повторить.
// Маскот — рассказчик, текст уходит в TTS.

export interface TalePage {
  emoji: string;
  text: string;
  // Если есть — на странице кнопка «Спой!». Поются midi-ноты по очереди.
  sing?: { midi: number; lyric: string }[];
  singHint?: string;
}

export interface FairyTale {
  id: string;
  flag: string;
  emoji: string;
  title: string;
  description: string;
  pages: TalePage[];
}

export const FAIRYTALES: FairyTale[] = [
  {
    id: 'teremok',
    flag: '🇷🇺',
    emoji: '🏠',
    title: 'Теремок',
    description: 'Каждый зверёк поёт на своей ноте',
    pages: [
      {
        emoji: '🏠',
        text: 'Стоит в поле теремок-теремок. Никого в нём нет.',
      },
      {
        emoji: '🐭',
        text: 'Бежит мимо мышка-норушка. Постучала и запищала тоненько.',
        sing: [
          { midi: 71, lyric: 'пи' },
          { midi: 71, lyric: 'пи' },
        ],
        singHint: 'Тонкий голосок — высоко!',
      },
      {
        emoji: '🐸',
        text: 'Прискакала лягушка-квакушка и заквакала.',
        sing: [
          { midi: 65, lyric: 'ква' },
          { midi: 65, lyric: 'ква' },
        ],
        singHint: 'Чуть пониже',
      },
      {
        emoji: '🐰',
        text: 'Прискакал зайчик и тихонько постучал.',
        sing: [
          { midi: 62, lyric: 'тук' },
          { midi: 62, lyric: 'тук' },
        ],
        singHint: 'Средний голос',
      },
      {
        emoji: '🐺',
        text: 'Пришёл волчок-серый бочок.',
        sing: [
          { midi: 57, lyric: 'у' },
          { midi: 57, lyric: 'у' },
        ],
        singHint: 'Низким голосом',
      },
      {
        emoji: '🐻',
        text: 'И вот пришёл медведь.',
        sing: [
          { midi: 55, lyric: 'у' },
          { midi: 55, lyric: 'у' },
        ],
        singHint: 'Самый низкий, медвежий',
      },
      {
        emoji: '🎉',
        text: 'Стали они в теремке жить-поживать, да песни напевать.',
      },
    ],
  },
  {
    id: 'kolobok',
    flag: '🇷🇺',
    emoji: '🟡',
    title: 'Колобок',
    description: 'Песенка колобка — каждый раз чуть выше',
    pages: [
      {
        emoji: '🟡',
        text: 'Испекла бабка колобка. Соскучился колобок на окошке и укатился.',
      },
      {
        emoji: '🐰',
        text: 'Катится колобок, а навстречу зайчик. Спой колобка.',
        sing: [
          { midi: 60, lyric: 'я' },
          { midi: 62, lyric: 'ко' },
          { midi: 64, lyric: 'ло' },
          { midi: 60, lyric: 'бок' },
        ],
        singHint: 'До-Ре-Ми-До',
      },
      {
        emoji: '🐺',
        text: 'Прокатился — встретил волка. Спой ему чуть повыше!',
        sing: [
          { midi: 62, lyric: 'я' },
          { midi: 64, lyric: 'ко' },
          { midi: 65, lyric: 'ло' },
          { midi: 62, lyric: 'бок' },
        ],
        singHint: 'Ре-Ми-Фа-Ре',
      },
      {
        emoji: '🐻',
        text: 'А вот и медведь! Спой ещё повыше.',
        sing: [
          { midi: 64, lyric: 'я' },
          { midi: 65, lyric: 'ко' },
          { midi: 67, lyric: 'ло' },
          { midi: 64, lyric: 'бок' },
        ],
        singHint: 'Ми-Фа-Соль-Ми',
      },
      {
        emoji: '🦊',
        text: 'И тут — лиса. Колобок спел самой высокой песенкой!',
        sing: [
          { midi: 67, lyric: 'я' },
          { midi: 69, lyric: 'ко' },
          { midi: 71, lyric: 'ло' },
          { midi: 67, lyric: 'бок' },
        ],
        singHint: 'Соль-Ля-Си-Соль',
      },
      {
        emoji: '🎉',
        text: 'Тут сказке конец, а кто слушал — молодец!',
      },
    ],
  },
  {
    id: 'goldfish',
    flag: '🇷🇺',
    emoji: '🐟',
    title: 'Золотая рыбка',
    description: 'Загадай желание на волшебной мелодии',
    pages: [
      {
        emoji: '🌊',
        text: 'Поймал старик невод с золотой рыбкой. Стала рыбка просить отпустить её.',
      },
      {
        emoji: '🐟',
        text: 'Спой волшебную фразу: «Чего тебе надобно, старче?»',
        sing: [
          { midi: 60, lyric: 'че' },
          { midi: 64, lyric: 'го' },
          { midi: 67, lyric: 'те' },
          { midi: 64, lyric: 'бе' },
        ],
        singHint: 'Загадочно: До-Ми-Соль-Ми',
      },
      {
        emoji: '🏠',
        text: 'Старик загадал новый дом. И вот дом готов!',
      },
      {
        emoji: '👑',
        text: 'Старуха загадала корону. Спой загадку посильнее!',
        sing: [
          { midi: 62, lyric: 'хо' },
          { midi: 65, lyric: 'чу' },
          { midi: 69, lyric: 'ко' },
          { midi: 65, lyric: 'ро' },
        ],
        singHint: 'Громко: Ре-Фа-Ля-Фа',
      },
      {
        emoji: '🌊',
        text: 'Захотела старуха стать царицей моря — и рыбка уплыла.',
      },
      {
        emoji: '🎉',
        text: 'Сказка учит: будь добрым — и волшебство останется с тобой.',
      },
    ],
  },
];

export function getTale(id: string): FairyTale | undefined {
  return FAIRYTALES.find(t => t.id === id);
}
