import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { analyzeVibrato, type VibratoMetrics, type VibratoResult } from '@/utils/vibratoAnalyzer';
import type { PitchSample } from '@/utils/patternAnalyzer';

// Фаза 1.2 README — тренировка вибрато. Целевая нота из vocalRange,
// 4 секунды записи pitch-истории, потом анализ амплитуды/частоты колебаний.

const RECORD_MS = 4000;

function pickTargetMidi(range: { lowMidi: number; highMidi: number } | null): number {
  if (!range) return 67; // G4 — комфортно
  return Math.round((range.lowMidi + range.highMidi) / 2);
}

type Phase = 'idle' | 'demo' | 'recording' | 'result';

export default function VibratoScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const player = useVoicePlayer('choir_aahs');
  const targetMidi = useMemo(() => pickTargetMidi(profile.vocalRange), [profile.vocalRange]);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  useEffect(() => {
    player.preload();
  }, []);

  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<VibratoResult | null>(null);
  const samplesRef = useRef<PitchSample[]>([]);
  const startMsRef = useRef(0);
  const phaseRef = useRef<Phase>('idle');
  phaseRef.current = phase;
  const greetedRef = useRef(false);

  // Анимированная «волнистая линия» цели — визуальная подсказка вибрато.
  const waveAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(waveAnim, { toValue: 1, duration: 200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(waveAnim, { toValue: -1, duration: 200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [waveAnim]);

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          'Спой "А-а-а" и покачай голосом, как будто укачиваешь меня.',
          { rate: 0.95 },
        ),
      500,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePitch = useCallback((p: PitchData | null) => {
    if (phaseRef.current !== 'recording') return;
    samplesRef.current.push({
      t: Date.now() - startMsRef.current,
      midi: p?.midi ?? -1,
    });
  }, []);

  const { isListening, pitch, start, stop } = useAudioPitch(handlePitch);

  // Прогресс + автостоп.
  useEffect(() => {
    if (phase !== 'recording') return;
    const id = setInterval(() => {
      const elapsed = Date.now() - startMsRef.current;
      setProgress(Math.min(1, elapsed / RECORD_MS));
      if (elapsed >= RECORD_MS) {
        clearInterval(id);
        finish();
      }
    }, 80);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const playDemo = useCallback(() => {
    setPhase('demo');
    voice.stop();
    // Эталон — просто длинная нота. Вибрато ребёнок добавляет сам.
    player.play(targetMidi, 2.5);
    setTimeout(() => setPhase('idle'), 2700);
  }, [player, targetMidi, voice]);

  const beginRecord = useCallback(async () => {
    voice.stop();
    samplesRef.current = [];
    startMsRef.current = Date.now();
    setProgress(0);
    setResult(null);
    setPhase('recording');
    phaseRef.current = 'recording';
    if (!isListening) await start();
  }, [isListening, start, voice]);

  const finish = useCallback(() => {
    if (isListening) stop();
    const res = analyzeVibrato(samplesRef.current);
    setResult(res);
    setPhase('result');
    phaseRef.current = 'result';
    if (res.ok && !profile.stickers.includes('vibrato-first')) {
      update({ stickers: [...profile.stickers, 'vibrato-first'] });
    }
    setTimeout(
      () => voice.speak(res.feedback, { rate: 0.95, pitch: res.ok ? 1.25 : 1.0 }),
      300,
    );
  }, [isListening, profile.stickers, stop, update, voice]);

  const retry = () => {
    setPhase('idle');
    setProgress(0);
    setResult(null);
  };

  const waveOffsetY = waveAnim.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] });

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            voice.stop();
            stop();
            router.back();
          }}
          style={styles.backBtn}
        >
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Вибрато</Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.mascotRow}>
        <Mascot
          isSpeaking={voice.isSpeaking}
          emotion={phase === 'recording' ? 'singing' : 'happy'}
          size={64}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>~ Вибрато ~</Text>
          <Text style={styles.heroSub}>Тяни ноту и качай голосом, как маятник</Text>
        </View>
      </View>

      {/* Целевая «волнистая» линия — визуальная подсказка стиля. Точки
          расставлены по синусу статически, вся строка плавно колеблется. */}
      <View style={styles.waveCard}>
        <Text style={styles.waveLabel}>Целевая «волна»</Text>
        <Animated.View
          style={[
            styles.waveRow,
            {
              transform: [
                {
                  translateY: waveAnim.interpolate({
                    inputRange: [-1, 1],
                    outputRange: [-6, 6],
                  }),
                },
              ],
            },
          ]}
        >
          {Array.from({ length: 18 }).map((_, i) => {
            const yOffset = Math.sin(i * 0.55) * 14;
            return (
              <View
                key={i}
                style={[styles.waveDot, { transform: [{ translateY: yOffset }] }]}
              />
            );
          })}
        </Animated.View>
        <Text style={styles.targetMidiLabel}>Спой ноту по середине, голос «ту-у-у-у»</Text>
      </View>

      {phase === 'recording' && (
        <View style={styles.recordCard}>
          <Text style={styles.recordTitle}>🎤 Качай голосом</Text>
          <View style={styles.progressBarOuter}>
            <View
              style={[
                styles.progressBarInner,
                { width: `${Math.round(progress * 100)}%` as any },
              ]}
            />
          </View>
          {pitch && (
            <Text style={styles.recordHint}>
              сейчас: {pitch.note}
              {pitch.octave}
            </Text>
          )}
          <TouchableOpacity style={styles.stopBtn} onPress={finish}>
            <Text style={styles.stopBtnText}>Стоп</Text>
          </TouchableOpacity>
        </View>
      )}

      {phase === 'result' && result && (
        <View
          style={[
            styles.resultCard,
            { borderColor: result.ok ? '#2ECC7188' : '#F39C1288' },
          ]}
        >
          <Text style={styles.resultTitle}>
            {result.ok ? '🌟 Получилось!' : '🙂 Почти'}
          </Text>
          <Text style={styles.resultFeedback}>{result.feedback}</Text>
          <MetricsRow m={result.metrics} />
          <View style={styles.actionsRow}>
            <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={retry}>
              <Text style={styles.btnText}>↻ Ещё раз</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.btn}
              onPress={() => {
                voice.stop();
                router.replace('/(tabs)' as any);
              }}
            >
              <Text style={styles.btnText}>🏠 Готово</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {(phase === 'idle' || phase === 'demo') && (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.btn, styles.btnSecondary]}
            onPress={playDemo}
            disabled={phase === 'demo'}
          >
            <Text style={styles.btnText}>
              {phase === 'demo' ? '🔊 Играю...' : '🔊 Послушать ноту'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btn} onPress={beginRecord}>
            <Text style={styles.btnText}>🎙 Спой с волной</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

function MetricsRow({ m }: { m: VibratoMetrics }) {
  return (
    <View style={styles.metricsRow}>
      <View style={styles.metricCell}>
        <Text style={styles.metricValue}>{m.frequencyHz.toFixed(1)}</Text>
        <Text style={styles.metricLabel}>Гц</Text>
      </View>
      <View style={styles.metricCell}>
        <Text style={styles.metricValue}>{m.amplitudeSemis.toFixed(2)}</Text>
        <Text style={styles.metricLabel}>полутон</Text>
      </View>
      <View style={styles.metricCell}>
        <Text style={styles.metricValue}>{(m.voicedMs / 1000).toFixed(1)}</Text>
        <Text style={styles.metricLabel}>сек</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#1A1A2E',
    padding: 20,
    paddingTop: 56,
    paddingBottom: 40,
    gap: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backBtn: { padding: 8, width: 40 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: {
    flex: 1, color: '#FFF', fontSize: 18, fontWeight: '700', textAlign: 'center',
  },
  mascotRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#16213E', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#2A2A4A',
  },
  heroTitle: { color: '#FFD700', fontSize: 18, fontWeight: '800' },
  heroSub: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 2 },
  waveCard: {
    backgroundColor: '#16213E', borderRadius: 18, padding: 16,
    borderWidth: 1, borderColor: '#2A2A4A', alignItems: 'center', gap: 8,
  },
  waveLabel: {
    color: '#888', fontSize: 11, fontWeight: '700',
    letterSpacing: 1, textTransform: 'uppercase',
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 60,
    gap: 8,
  },
  waveDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FFD700',
  },
  targetMidiLabel: { color: '#FFD700', fontSize: 13, fontWeight: '700' },
  recordCard: {
    backgroundColor: '#16213E', borderRadius: 18, padding: 18,
    alignItems: 'center', gap: 10, borderWidth: 1, borderColor: '#E9456066',
  },
  recordTitle: { color: '#E94560', fontSize: 18, fontWeight: '800' },
  recordHint: { color: '#AAA', fontSize: 12 },
  progressBarOuter: {
    width: '100%', height: 14, borderRadius: 7,
    backgroundColor: '#0F1A2E', overflow: 'hidden',
    borderWidth: 1, borderColor: '#2A2A4A',
  },
  progressBarInner: { height: '100%', backgroundColor: '#E94560', minWidth: 4 },
  stopBtn: {
    backgroundColor: '#2ECC71', borderRadius: 50,
    paddingHorizontal: 22, paddingVertical: 10,
  },
  stopBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  resultCard: {
    backgroundColor: '#16213E', borderRadius: 18, padding: 18,
    alignItems: 'center', gap: 10, borderWidth: 2,
  },
  resultTitle: { color: '#FFD700', fontSize: 22, fontWeight: '800' },
  resultFeedback: {
    color: '#FFF', fontSize: 14, fontWeight: '600',
    textAlign: 'center', lineHeight: 20,
  },
  metricsRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  metricCell: {
    backgroundColor: '#0F1A2E', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 8,
    alignItems: 'center', borderWidth: 1, borderColor: '#2A2A4A',
    minWidth: 70,
  },
  metricValue: { color: '#FFD700', fontSize: 20, fontWeight: '800' },
  metricLabel: { color: '#888', fontSize: 10, marginTop: 2 },
  actionsRow: {
    flexDirection: 'row', gap: 10, justifyContent: 'center', flexWrap: 'wrap',
  },
  btn: {
    backgroundColor: '#E94560', borderRadius: 50,
    paddingHorizontal: 22, paddingVertical: 12,
    minWidth: 140, alignItems: 'center',
  },
  btnSecondary: {
    backgroundColor: '#16213E', borderWidth: 1, borderColor: '#2A2A4A',
  },
  btnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
});
