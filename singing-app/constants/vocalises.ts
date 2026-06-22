// Короткие распевки на 3–5 нот: classic мa-мэ-ми-мо-му, прыжки, волна.
// baseMidi — стартовая нота в C-мажоре; реальная нота сдвигается под
// диапазон ребёнка через transposeToRange (см. utils/pitchMatch.ts).

export interface VocaliseStep {
  midiOffset: number;
  syllable: string;
}

export interface Vocalise {
  id: string;
  name: string;
  description: string;
  emoji: string;
  baseMidi: number;
  steps: VocaliseStep[];
}

export const VOCALISES: Vocalise[] = [
  {
    id: 'ladder-up',
    name: 'Лесенка',
    description: 'До-Ре-Ми-Фа-Соль',
    emoji: '🪜',
    baseMidi: 60,
    steps: [
      { midiOffset: 0, syllable: 'ма' },
      { midiOffset: 2, syllable: 'мэ' },
      { midiOffset: 4, syllable: 'ми' },
      { midiOffset: 5, syllable: 'мо' },
      { midiOffset: 7, syllable: 'му' },
    ],
  },
  {
    id: 'arpeggio',
    name: 'Прыжки',
    description: 'До-Ми-Соль',
    emoji: '🦘',
    baseMidi: 60,
    steps: [
      { midiOffset: 0, syllable: 'ля' },
      { midiOffset: 4, syllable: 'ля' },
      { midiOffset: 7, syllable: 'ля' },
    ],
  },
  {
    id: 'wave',
    name: 'Волна',
    description: 'До-Ре-Ми-Ре-До',
    emoji: '🌊',
    baseMidi: 60,
    steps: [
      { midiOffset: 0, syllable: 'на' },
      { midiOffset: 2, syllable: 'на' },
      { midiOffset: 4, syllable: 'на' },
      { midiOffset: 2, syllable: 'на' },
      { midiOffset: 0, syllable: 'на' },
    ],
  },
];

export function getVocalise(id: string): Vocalise {
  return VOCALISES.find(v => v.id === id) ?? VOCALISES[0];
}
