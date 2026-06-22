// Фаза 3.3 README — музыкальная энциклопедия. MVP на 6 инструментах,
// которые уже умеет useVoicePlayer через soundfont-player. Никаких новых
// сэмплов — экономим трафик.

import type { VoiceInstrument } from '@/hooks/useVoicePlayer';

export interface InstrumentDemoNote {
  midi: number;
  // Длительность ноты в секундах. У клавишных и щипковых — короче,
  // у духовых и хора — длиннее, чтобы тембр успел «развернуться».
  durationSec: number;
  // Пауза перед следующей нотой (от начала текущей). Если опущена —
  // ноты ставятся подряд по durationSec.
  startAtMs?: number;
}

export interface Instrument {
  id: VoiceInstrument;
  emoji: string;
  // Имя для ребёнка (не научное), уровень 5–10 лет.
  name: string;
  // 1–2 коротких предложения, тёплый тон. Озвучивается маскотом.
  description: string;
  // «Спой как ...» — подсказка для подражания тембру.
  imitateHint: string;
  // Короткая демо-мелодия в детском диапазоне C4–C5.
  demo: InstrumentDemoNote[];
}

export const INSTRUMENTS: Instrument[] = [
  {
    id: 'acoustic_grand_piano',
    emoji: '🎹',
    name: 'Фортепиано',
    description:
      'Большой инструмент с чёрными и белыми клавишами. Нажимаешь — и звучит нота!',
    imitateHint: 'Спой ровно и чётко, как нажатие клавиши.',
    demo: [
      { midi: 60, durationSec: 0.6 },
      { midi: 64, durationSec: 0.6, startAtMs: 500 },
      { midi: 67, durationSec: 0.6, startAtMs: 1000 },
      { midi: 72, durationSec: 1.2, startAtMs: 1500 },
    ],
  },
  {
    id: 'acoustic_guitar_nylon',
    emoji: '🎸',
    name: 'Гитара',
    description:
      'Шесть струн — и можно петь любые песни. Гитару легко взять с собой!',
    imitateHint: 'Спой коротко, отрывисто — как щипок струны.',
    demo: [
      { midi: 60, durationSec: 0.5 },
      { midi: 64, durationSec: 0.5, startAtMs: 400 },
      { midi: 67, durationSec: 0.5, startAtMs: 800 },
      { midi: 64, durationSec: 0.5, startAtMs: 1200 },
      { midi: 60, durationSec: 1.0, startAtMs: 1600 },
    ],
  },
  {
    id: 'violin',
    emoji: '🎻',
    name: 'Скрипка',
    description:
      'Маленькая, но звучит как поющий голос. Играют по струнам смычком.',
    imitateHint: 'Тяни ноту плавно и долго, как скрипка.',
    demo: [
      { midi: 67, durationSec: 1.2 },
      { midi: 69, durationSec: 1.2, startAtMs: 900 },
      { midi: 71, durationSec: 1.2, startAtMs: 1800 },
      { midi: 72, durationSec: 1.8, startAtMs: 2700 },
    ],
  },
  {
    id: 'flute',
    emoji: '🪈',
    name: 'Флейта',
    description:
      'Длинная трубочка. Дуешь в неё — и получается волшебная мелодия.',
    imitateHint: 'Спой высоко и мягко, как будто дуешь в трубочку.',
    demo: [
      { midi: 72, durationSec: 0.8 },
      { midi: 71, durationSec: 0.8, startAtMs: 600 },
      { midi: 69, durationSec: 0.8, startAtMs: 1200 },
      { midi: 67, durationSec: 0.8, startAtMs: 1800 },
      { midi: 65, durationSec: 1.4, startAtMs: 2400 },
    ],
  },
  {
    id: 'choir_aahs',
    emoji: '👥',
    name: 'Хор',
    description:
      'Это много голосов поют вместе. Получается красиво и торжественно!',
    imitateHint: 'Открой рот пошире и тяни «ааа» долго-долго.',
    demo: [
      { midi: 60, durationSec: 2.5 },
      { midi: 64, durationSec: 2.5, startAtMs: 0 },
      { midi: 67, durationSec: 2.5, startAtMs: 0 },
    ],
  },
  {
    id: 'voice_oohs',
    emoji: '🎤',
    name: 'Голос «ооо»',
    description:
      'Мягкий голос на «ооо» — спокойный, как колыбельная.',
    imitateHint: 'Сложи губы трубочкой и спой «оооо» ровно.',
    demo: [
      { midi: 64, durationSec: 1.2 },
      { midi: 67, durationSec: 1.2, startAtMs: 900 },
      { midi: 64, durationSec: 1.2, startAtMs: 1800 },
      { midi: 60, durationSec: 1.8, startAtMs: 2700 },
    ],
  },
];

export function getInstrument(id: string): Instrument | undefined {
  return INSTRUMENTS.find(i => i.id === id);
}
