export interface SongNote {
  midi: number;
  start: number;
  duration: number;
  lyric: string;
  // Если true — это партия маскота: соло-инструмент играет ноту, ребёнок
  // слушает. Очки за эту ноту не начисляются и не вычитаются.
  byMascot?: boolean;
}

export interface Song {
  id: string;
  title: string;
  description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  bpm: number;
  notes: SongNote[];
  // Колыбельная: маскот «засыпает» через несколько секунд после старта.
  isLullaby?: boolean;
  // Дуэт: используется чтобы в UI показать пиктограмму «🦊 поёт» / «🧒 пой».
  isDuet?: boolean;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToName(midi: number): { note: string; octave: number } {
  const noteIndex = midi % 12;
  const octave = Math.floor(midi / 12) - 1;
  return { note: NOTE_NAMES[noteIndex], octave };
}

function buildSong(
  beat: number,
  seq: Array<[number, string, number?]>,
  startOffset = 500,
): SongNote[] {
  let t = startOffset;
  return seq.map(([midi, lyric, beats = 1]) => {
    const note: SongNote = { midi, start: t, duration: beats * beat - 80, lyric };
    t += beats * beat;
    return note;
  });
}

const DO_RE_MI = buildSong(600, [
  [60, 'До'],
  [62, 'Ре'],
  [64, 'Ми'],
  [65, 'Фа'],
  [67, 'Соль'],
  [69, 'Ля'],
  [71, 'Си'],
  [72, 'До'],
]);

const TWINKLE = buildSong(500, [
  [60, 'Twin'],
  [60, 'kle'],
  [67, 'twin'],
  [67, 'kle'],
  [69, 'lit'],
  [69, 'tle'],
  [67, 'star', 2],
  [65, 'how'],
  [65, 'I'],
  [64, 'won'],
  [64, 'der'],
  [62, 'what'],
  [62, 'you'],
  [60, 'are', 2],
]);

const MARY = buildSong(500, [
  [64, 'Ma'],
  [62, 'ry'],
  [60, 'had'],
  [62, 'a'],
  [64, 'lit'],
  [64, 'tle'],
  [64, 'lamb', 2],
  [62, 'lit'],
  [62, 'tle'],
  [62, 'lamb', 2],
  [64, 'lit'],
  [67, 'tle'],
  [67, 'lamb', 2],
]);

const BROTHER_JOHN = buildSong(550, [
  [60, 'Бра'],
  [62, 'тец'],
  [64, 'Я'],
  [60, 'ков'],
  [60, 'Бра'],
  [62, 'тец'],
  [64, 'Я'],
  [60, 'ков'],
  [64, 'Спи'],
  [65, 'те'],
  [67, 'ль', 2],
  [64, 'вы'],
  [65, 'спи'],
  [67, 'те', 2],
]);

const HAPPY_BIRTHDAY = buildSong(450, [
  [67, 'Hap'],
  [67, 'py'],
  [69, 'birth'],
  [67, 'day'],
  [72, 'to'],
  [71, 'you', 2],
  [67, 'Hap'],
  [67, 'py'],
  [69, 'birth'],
  [67, 'day'],
  [74, 'to'],
  [72, 'you', 2],
  [67, 'Hap'],
  [67, 'py'],
  [79, 'birth'],
  [76, 'day'],
  [72, 'dear'],
  [71, 'friend', 2],
  [77, 'Hap'],
  [77, 'py'],
  [76, 'birth'],
  [72, 'day'],
  [74, 'to'],
  [72, 'you', 2],
]);

const JINGLE_BELLS = buildSong(380, [
  [64, 'Jin'],
  [64, 'gle'],
  [64, 'bells', 2],
  [64, 'jin'],
  [64, 'gle'],
  [64, 'bells', 2],
  [64, 'jin'],
  [67, 'gle'],
  [60, 'all'],
  [62, 'the'],
  [64, 'way', 4],
  [65, 'oh'],
  [65, 'what'],
  [65, 'fun'],
  [65, 'it'],
  [64, 'is'],
  [64, 'to'],
  [64, 'ride'],
]);

// Простая колыбельная на 5 нотах вокруг До-мажора. Намеренно медленная (700мс
// на долю) и узкого диапазона — чтобы спокойно петь перед сном.
const LULLABY = buildSong(700, [
  [64, 'Спи'],
  [62, 'ма'],
  [60, 'лыш', 2],
  [62, 'спать'],
  [64, 'по'],
  [62, 'ра', 2],
  [60, 'за'],
  [62, 'кры'],
  [64, 'вай'],
  [62, 'глаз'],
  [60, 'ки', 2],
]);

// Помечаем первую половину песни нот как партию маскота. Для канонов
// (Brother John) подходит идеально: маскот «запевает», ребёнок повторяет.
function withDuetSplit(
  notes: SongNote[],
  firstHalfByMascot: boolean,
): SongNote[] {
  const half = Math.ceil(notes.length / 2);
  return notes.map((n, i) => ({
    ...n,
    byMascot: firstHalfByMascot ? i < half : i >= half,
  }));
}

const BROTHER_JOHN_DUET = withDuetSplit(BROTHER_JOHN, true);

const CHIZHIK = buildSong(400, [
  [67, 'Чи'],
  [64, 'жик'],
  [67, 'пы'],
  [64, 'жик'],
  [60, 'где'],
  [65, 'ты'],
  [62, 'был', 2],
  [69, 'На'],
  [65, 'Фон'],
  [62, 'тан'],
  [65, 'ке'],
  [64, 'во'],
  [60, 'ду'],
  [60, 'пил', 2],
]);

export const SONGS: Song[] = [
  {
    id: 'do-re-mi',
    title: 'Гамма До-мажор',
    description: 'Простая гамма для разогрева голоса',
    difficulty: 'easy',
    bpm: 100,
    notes: DO_RE_MI,
  },
  {
    id: 'twinkle',
    title: 'Twinkle Twinkle',
    description: 'Классическая детская песенка',
    difficulty: 'easy',
    bpm: 120,
    notes: TWINKLE,
  },
  {
    id: 'mary',
    title: 'Mary Had a Little Lamb',
    description: 'Узнаваемая мелодия в среднем темпе',
    difficulty: 'medium',
    bpm: 120,
    notes: MARY,
  },
  {
    id: 'brother-john',
    title: 'Братец Яков',
    description: 'Канон в среднем диапазоне',
    difficulty: 'medium',
    bpm: 110,
    notes: BROTHER_JOHN,
  },
  {
    id: 'happy-birthday',
    title: 'Happy Birthday',
    description: 'Самая известная мелодия в мире',
    difficulty: 'medium',
    bpm: 130,
    notes: HAPPY_BIRTHDAY,
  },
  {
    id: 'jingle-bells',
    title: 'Jingle Bells',
    description: 'Новогодняя классика — припев',
    difficulty: 'easy',
    bpm: 150,
    notes: JINGLE_BELLS,
  },
  {
    id: 'chizhik',
    title: 'Чижик-пыжик',
    description: 'Народная русская песенка',
    difficulty: 'easy',
    bpm: 140,
    notes: CHIZHIK,
  },
  {
    id: 'lullaby',
    title: 'Колыбельная',
    description: 'Спокойная песня — маскот засыпает',
    difficulty: 'easy',
    bpm: 80,
    notes: LULLABY,
    isLullaby: true,
  },
  {
    id: 'brother-john-duet',
    title: 'Братец Яков (дуэт)',
    description: 'Маскот запевает, ты подхватываешь',
    difficulty: 'medium',
    bpm: 110,
    notes: BROTHER_JOHN_DUET,
    isDuet: true,
  },
];

export function getSong(id: string): Song {
  return SONGS.find(s => s.id === id) ?? SONGS[0];
}
