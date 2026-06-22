import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const NOTE_RU = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];

function midiLabel(midi: number): string {
  const idx = ((midi % 12) + 12) % 12;
  return NOTE_RU[idx];
}

interface PianoKeyboardProps {
  midis: number[];
  onPress: (midi: number) => void;
  // Зелёная подсветка — правильная нота (после ответа).
  correctMidi?: number | null;
  // Красная подсветка — выбранный, но неправильный.
  wrongMidi?: number | null;
  // Любой пользовательский выбор — лёгкая рамка.
  pickedMidi?: number | null;
  disabled?: boolean;
  showLabels?: boolean;
}

export function PianoKeyboard({
  midis,
  onPress,
  correctMidi,
  wrongMidi,
  pickedMidi,
  disabled,
  showLabels = true,
}: PianoKeyboardProps) {
  return (
    <View style={styles.row}>
      {midis.map(m => {
        const isCorrect = correctMidi === m;
        const isWrong = wrongMidi === m;
        const isPicked = pickedMidi === m && !isCorrect && !isWrong;
        return (
          <TouchableOpacity
            key={m}
            style={[
              styles.key,
              isCorrect && styles.keyCorrect,
              isWrong && styles.keyWrong,
              isPicked && styles.keyPicked,
              disabled && !isCorrect && !isWrong && styles.keyDisabled,
            ]}
            onPress={() => onPress(m)}
            activeOpacity={0.7}
            disabled={disabled}
          >
            {showLabels && (
              <Text
                style={[
                  styles.label,
                  isCorrect && styles.labelCorrect,
                  isWrong && styles.labelWrong,
                ]}
              >
                {midiLabel(m)}
              </Text>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  key: {
    backgroundColor: '#F5F5F5',
    minWidth: 54,
    height: 120,
    borderRadius: 10,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  keyCorrect: {
    backgroundColor: '#2ECC71',
    borderColor: '#27AE60',
  },
  keyWrong: {
    backgroundColor: '#E94560',
    borderColor: '#B0344A',
  },
  keyPicked: {
    borderColor: '#FFD700',
    borderWidth: 3,
  },
  keyDisabled: {
    opacity: 0.55,
  },
  label: {
    color: '#1A1A2E',
    fontSize: 14,
    fontWeight: '700',
  },
  labelCorrect: {
    color: '#FFFFFF',
  },
  labelWrong: {
    color: '#FFFFFF',
  },
});
