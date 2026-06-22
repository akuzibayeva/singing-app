import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useVoiceRange } from '@/hooks/useVoiceRange';
import { Mascot } from '@/components/Mascot';
import { PitchBall } from '@/components/PitchBall';
import { PointingHand } from '@/components/PointingHand';

const NOTES = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];

function midiLabel(midi: number): string {
  const idx = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTES[idx]}${oct}`;
}

export default function VoiceRangeScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const range = useVoiceRange();
  // Параметр onboarding=1 ставится из onboard-level. В этом режиме
  // выход ведёт на первый урок, а не назад в карту.
  const params = useLocalSearchParams<{ onboarding?: string }>();
  const isOnboarding = params.onboarding === '1';

  // Награждаем стикером в первый раз, когда диапазон записан.
  useEffect(() => {
    if (range.phase === 'highDone' && range.lowMidi && range.highMidi) {
      if (!profile.stickers.includes('voice-checked')) {
        update({ stickers: [...profile.stickers, 'voice-checked'] });
      }
    }
  }, [range.phase]);

  useEffect(() => {
    if (!voice.supported) return;
    const t = setTimeout(
      () =>
        voice.speak(
          'Сейчас проверим твой голос. Сначала спой как можно ниже, как медведь!',
        ),
      500,
    );
    return () => {
      clearTimeout(t);
      voice.stop();
    };
  }, [voice.supported]);

  useEffect(() => {
    return () => {
      range.stopMic();
    };
  }, []);

  useEffect(() => {
    if (range.phase === 'lowDone') {
      voice.speak('Отлично! Теперь спой высоко, как мышка!');
    } else if (range.phase === 'highDone' && range.lowMidi && range.highMidi) {
      voice.speak('Готово! Я запомнила твой голос.');
      update({
        vocalRange: {
          lowMidi: range.lowMidi,
          highMidi: range.highMidi,
          testedAt: new Date().toISOString(),
        },
      });
    }
  }, [range.phase]);

  const exitTest = () => {
    voice.stop();
    range.stopMic();
    if (isOnboarding) {
      // После регистрации сразу карта островов — ребёнок сам выбирает,
      // что попробовать. Раньше форсили в первый урок, что путало.
      router.replace('/(tabs)' as any);
    } else {
      router.back();
    }
  };

  const skipTest = () => {
    voice.stop();
    range.stopMic();
    router.replace('/(tabs)' as any);
  };

  if (range.phase === 'finished' || (range.phase === 'highDone' && range.lowMidi && range.highMidi)) {
    return (
      <View style={styles.resultContainer}>
        <Mascot isSpeaking={voice.isSpeaking} emotion="cheering" size={80} />
        <Text style={styles.title}>Твой голос!</Text>
        <View style={styles.rangeRow}>
          <View style={styles.rangeBox}>
            <Text style={styles.rangeLabel}>Низкая</Text>
            <Text style={styles.rangeValue}>{midiLabel(range.lowMidi!)}</Text>
          </View>
          <Text style={styles.rangeDash}>—</Text>
          <View style={styles.rangeBox}>
            <Text style={styles.rangeLabel}>Высокая</Text>
            <Text style={styles.rangeValue}>{midiLabel(range.highMidi!)}</Text>
          </View>
        </View>
        <Text style={styles.rangeNote}>
          Это {range.highMidi! - range.lowMidi!} полутонов!
        </Text>
        <TouchableOpacity style={styles.button} onPress={exitTest}>
          <Text style={styles.buttonText}>Готово 🏠</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isCapturing = range.phase === 'low' || range.phase === 'high';
  const isLow = range.phase === 'low' || range.phase === 'idle';
  const targetMidi = isLow ? 50 : 72;
  const targetLabel = isLow ? '🐻 Низко' : '🐭 Высоко';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={exitTest} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Тест голоса</Text>
        {isOnboarding ? (
          <TouchableOpacity onPress={skipTest} style={styles.skipBtn}>
            <Text style={styles.skipText}>Пропустить →</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      <Mascot isSpeaking={voice.isSpeaking} size={64} />

      <Text style={styles.bigPrompt}>
        {range.phase === 'idle'
          ? '🐻 Спой как медведь, низко!'
          : range.phase === 'low'
            ? '🐻 Тяни ноту низко...'
            : range.phase === 'lowDone'
              ? '✓ Низкая записана!'
              : range.phase === 'high'
                ? '🐭 Тяни ноту высоко...'
                : '✓ Высокая записана!'}
      </Text>

      <PitchBall
        targetMidi={targetMidi}
        currentMidi={range.pitch?.midi ?? null}
        matchLevel="idle"
        isListening={range.isListening}
        targetLabel={targetLabel}
        height={280}
        rangeMin={36}
        rangeMax={84}
      />

      {isCapturing && (
        <View style={styles.progressBarOuter}>
          <View
            style={[
              styles.progressBarInner,
              {
                width: `${Math.round(range.progress * 100)}%` as any,
                backgroundColor: isLow ? '#3498DB' : '#E74C3C',
              },
            ]}
          />
        </View>
      )}

      <View style={styles.controls}>
        {!range.isListening && (
          <View style={styles.micWrap}>
            <PointingHand direction="right" size={28} />
            <TouchableOpacity style={styles.button} onPress={range.startMic}>
              <Text style={styles.buttonText}>🎙 Включить микрофон</Text>
            </TouchableOpacity>
          </View>
        )}

        {range.isListening && range.phase === 'idle' && (
          <TouchableOpacity
            style={[styles.button, styles.buttonPrimary]}
            onPress={() => range.startCapture('low')}
          >
            <Text style={styles.buttonText}>▶ Поехали! Поём низко</Text>
          </TouchableOpacity>
        )}

        {range.phase === 'lowDone' && (
          <TouchableOpacity
            style={[styles.button, styles.buttonPrimary]}
            onPress={() => range.startCapture('high')}
          >
            <Text style={styles.buttonText}>Дальше — поём высоко →</Text>
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#1A1A2E',
    alignItems: 'center',
    padding: 20,
    paddingTop: 56,
    paddingBottom: 48,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 380,
    justifyContent: 'space-between',
  },
  backBtn: { padding: 8 },
  backText: { color: '#AAA', fontSize: 22 },
  skipBtn: { padding: 8 },
  skipText: { color: '#AAA', fontSize: 13, fontWeight: '600' },
  headerTitle: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  bigPrompt: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  progressBarOuter: {
    width: '100%',
    maxWidth: 360,
    height: 14,
    backgroundColor: '#16213E',
    borderRadius: 7,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  progressBarInner: {
    height: '100%',
    borderRadius: 7,
    minWidth: 4,
  },
  controls: {
    alignItems: 'center',
    gap: 12,
  },
  micWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  button: {
    backgroundColor: '#444',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 50,
  },
  buttonPrimary: { backgroundColor: '#E94560' },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  resultContainer: {
    flex: 1,
    backgroundColor: '#1A1A2E',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 16,
  },
  title: {
    color: '#FFF',
    fontSize: 24,
    fontWeight: 'bold',
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginVertical: 8,
  },
  rangeBox: {
    backgroundColor: '#16213E',
    paddingHorizontal: 22,
    paddingVertical: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    alignItems: 'center',
  },
  rangeLabel: { color: '#888', fontSize: 12 },
  rangeValue: { color: '#FFD700', fontSize: 28, fontWeight: '800', marginTop: 4 },
  rangeDash: { color: '#888', fontSize: 24 },
  rangeNote: { color: '#AAA', fontSize: 14 },
});
