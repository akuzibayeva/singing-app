import { StyleSheet, Text, View } from 'react-native';
import { getCharacter, midiToStaffStep, NOTE_CHARACTERS } from '@/constants/sightSinging';

// Фаза 1.4 README — мини нотный стан без SVG (react-native-svg не установлен).
// 5 горизонтальных линий + ноты-зверюшки на конкретных Y-позициях по midi.
// Подсветка currentIdx и done[] помогает ребёнку следить за чтением.

interface Props {
  notes: number[];
  currentIdx?: number;
  done?: boolean[];
  height?: number;
}

// Распределяем шаги по высоте: всего 8 шагов (C4..C5), 4 «линии» приходятся
// на нечётные шаги (E4/G4/B4/D5/F5), для MVP игнорируем верх и низ.
const STEP_COUNT = 8;

// Карта: ступень → находится ли точно на линии (для рисования «галстука»).
function isOnLine(step: number): boolean {
  // E4=2, G4=4, B4=6, D5=8 — на линиях. Для MVP условие.
  return step === 2 || step === 4 || step === 6;
}

export function NotationStaff({ notes, currentIdx = -1, done = [], height = 160 }: Props) {
  const stepHeight = height / (STEP_COUNT + 1);
  const stepY = (step: number) => height - (step + 1) * stepHeight;

  // 5 линий стана — рисуем их между ступенями 2..6 (E4..B4 + чуть выше).
  const lineSteps = [2, 3, 4, 5, 6];

  return (
    <View style={[styles.frame, { height: height + 40 }]}>
      <View style={[styles.staffArea, { height }]}>
        {/* Линии */}
        {lineSteps.map(s => (
          <View key={`line-${s}`} style={[styles.line, { top: stepY(s) }]} />
        ))}

        {/* Ноты */}
        {notes.map((midi, i) => {
          const step = midiToStaffStep(midi);
          const x = ((i + 1) / (notes.length + 1)) * 100;
          const ch = getCharacter(midi);
          const isCurrent = i === currentIdx;
          const isDone = done[i];
          return (
            <View
              key={`note-${i}`}
              style={[
                styles.note,
                {
                  top: stepY(step) - 16,
                  left: `${x}%` as any,
                },
              ]}
            >
              {/* Если нота под нижней линией (C4=0/D4=1) — рисуем доп. ledger line. */}
              {step <= 1 && (
                <View style={[styles.ledger, { top: 18 }]} />
              )}
              <View
                style={[
                  styles.noteDot,
                  isCurrent && styles.noteDotCurrent,
                  isDone && styles.noteDotDone,
                  isOnLine(step) && styles.noteDotOnLine,
                ]}
              >
                <Text style={styles.noteEmoji}>{ch?.emoji ?? '🎵'}</Text>
              </View>
              <Text
                style={[
                  styles.noteName,
                  isCurrent && { color: '#FFD700' },
                  isDone && { color: '#2ECC71' },
                ]}
              >
                {ch?.ruName ?? ''}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// Маленькая «легенда»: нота-персонаж → имя.
export function NoteLegend({ notes }: { notes: number[] }) {
  const uniq = Array.from(new Set(notes));
  return (
    <View style={styles.legend}>
      {uniq.map(midi => {
        const ch = NOTE_CHARACTERS.find(c => c.midi === midi);
        if (!ch) return null;
        return (
          <View key={midi} style={styles.legendItem}>
            <Text style={styles.legendEmoji}>{ch.emoji}</Text>
            <Text style={styles.legendText}>{ch.ruName}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: '#FAF6E8',
    borderRadius: 14,
    padding: 14,
    borderWidth: 2,
    borderColor: '#D6B97A',
  },
  staffArea: {
    position: 'relative',
    width: '100%',
  },
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: '#7A5C2E',
  },
  ledger: {
    position: 'absolute',
    left: -8,
    width: 48,
    height: 2,
    backgroundColor: '#7A5C2E',
  },
  note: {
    position: 'absolute',
    marginLeft: -18,
    alignItems: 'center',
    width: 50,
  },
  noteDot: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFF',
    borderWidth: 2,
    borderColor: '#7A5C2E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteDotOnLine: {
    // Когда нота сидит «на линии» — линия идёт сквозь центр, кружок
    // должен быть чуть толще для контраста.
    borderWidth: 3,
  },
  noteDotCurrent: {
    backgroundColor: '#FFF6C8',
    borderColor: '#E94560',
    transform: [{ scale: 1.1 }],
  },
  noteDotDone: {
    backgroundColor: '#D7F5DC',
    borderColor: '#2ECC71',
  },
  noteEmoji: { fontSize: 22 },
  noteName: {
    color: '#5D3F18',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16213E',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  legendEmoji: { fontSize: 18 },
  legendText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
});
