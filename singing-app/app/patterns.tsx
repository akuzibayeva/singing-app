import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { PitchBall } from '@/components/PitchBall';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { PATTERNS, type PatternKind } from '@/constants/patterns';
import { analyzePattern, type PitchSample, type PatternResult } from '@/utils/patternAnalyzer';
import { transposeToRange } from '@/utils/pitchMatch';

// Фаза 1.1 README — отдельный экран обучения интонационным паттернам.
// Один цикл = три упражнения подряд: глиссандо → стаккато → легато.

type Phase = 'intro' | 'listen' | 'sing' | 'result';

const RECORD_MS = 4500;

interface PatternState {
  result: PatternResult | null;
  bestStars: number;
}

export default function PatternsScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const player = useVoicePlayer('flute');

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  useEffect(() => {
    player.preload();
  }, []);

  // Транспонируем целевые ноты под диапазон ребёнка (как в lesson).
  const patterns = useMemo(
    () =>
      PATTERNS.map(p => ({
        ...p,
        notes: transposeToRange(
          p.notes.map(midi => ({ midi })),
          profile.vocalRange,
        ).map(n => n.midi),
      })),
    [profile.vocalRange],
  );

  const [stepIdx, setStepIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('intro');
  const [recordingProgress, setRecordingProgress] = useState(0);
  const [states, setStates] = useState<PatternState[]>(
    () => patterns.map(() => ({ result: null, bestStars: 0 })),
  );
  const samplesRef = useRef<PitchSample[]>([]);
  const recordStartRef = useRef(0);
  const introSpokenRef = useRef<Set<number>>(new Set());

  const current = patterns[stepIdx];
  const currentState = states[stepIdx];

  // Захват сэмплов с временной меткой. -1 = тишина (важно для сегментации).
  const handlePitch = useCallback(
    (p: PitchData | null) => {
      if (phase !== 'sing') return;
      const t = Date.now() - recordStartRef.current;
      samplesRef.current.push({ t, midi: p?.midi ?? -1 });
    },
    [phase],
  );

  const { isListening, pitch, start, stop } = useAudioPitch(handlePitch);

  // Вступление маскота — по разу на упражнение.
  // Без setTimeout — iPhone Safari теряет user-gesture при задержке.
  useEffect(() => {
    if (!voice.supported) return;
    if (introSpokenRef.current.has(stepIdx)) return;
    introSpokenRef.current.add(stepIdx);
    voice.speak(current.mascotPrompt, { rate: 0.95 });
    // Deps только [stepIdx]: voice — нестабильный объект.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIdx]);

  const playReference = useCallback(async () => {
    setPhase('listen');
    voice.stop();
    if (current.id === 'glissando') {
      // Серия близких полутонов с короткой длительностью даёт ощущение скольжения.
      const [a, b] = [current.notes[0], current.notes[current.notes.length - 1]];
      const step = a < b ? 1 : -1;
      const steps: number[] = [];
      for (let m = a; step > 0 ? m <= b : m >= b; m += step) steps.push(m);
      for (let i = 0; i < steps.length; i++) {
        setTimeout(() => player.play(steps[i], 0.18), i * 90);
      }
    } else if (current.id === 'staccato') {
      current.notes.forEach((m, i) => {
        setTimeout(() => player.play(m, 0.25), i * 500);
      });
    } else {
      // legato — две ноты подряд, каждая ~1 сек, без паузы.
      current.notes.forEach((m, i) => {
        setTimeout(() => player.play(m, 1.0), i * 950);
      });
    }
    // После проигрывания возвращаемся в intro, чтобы кнопка «Микрофон» снова работала.
    setTimeout(() => setPhase('intro'), Math.max(1500, current.notes.length * 600));
  }, [current, player, voice]);

  const beginSing = useCallback(async () => {
    voice.stop();
    samplesRef.current = [];
    recordStartRef.current = Date.now();
    setRecordingProgress(0);
    setPhase('sing');
    if (!isListening) await start();
  }, [isListening, start, voice]);

  // Прогресс-бар записи и автостоп.
  useEffect(() => {
    if (phase !== 'sing') return;
    const startedAt = Date.now();
    const tick = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setRecordingProgress(Math.min(1, elapsed / RECORD_MS));
      if (elapsed >= RECORD_MS) {
        clearInterval(tick);
        finishRecord();
      }
    }, 80);
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const finishRecord = useCallback(() => {
    if (isListening) stop();
    const samples = samplesRef.current;
    const result = analyzePattern(current.id as PatternKind, samples, current.notes);
    const stars = result.ok ? 1 + result.starsBonus : 0;
    setStates(prev => {
      const next = [...prev];
      next[stepIdx] = {
        result,
        bestStars: Math.max(prev[stepIdx].bestStars, stars),
      };
      return next;
    });
    setPhase('result');
    setTimeout(
      () =>
        voice.speak(result.feedback, { rate: 0.95, pitch: result.ok ? 1.25 : 1.0 }),
      300,
    );
  }, [current, isListening, stepIdx, stop, voice]);

  const goNext = () => {
    voice.stop();
    if (stepIdx + 1 >= patterns.length) {
      finishSession();
      return;
    }
    setStepIdx(stepIdx + 1);
    setPhase('intro');
    setRecordingProgress(0);
  };

  const retry = () => {
    voice.stop();
    setPhase('intro');
    setRecordingProgress(0);
  };

  const finishSession = () => {
    const totalStars = states.reduce((s, x) => s + x.bestStars, 0);
    const allDone = states.every(s => s.result?.ok);
    const newStickers: string[] = [];
    if (allDone && !profile.stickers.includes('patterns-first')) newStickers.push('patterns-first');

    update({
      totalStars: profile.totalStars + totalStars,
      stickers: newStickers.length
        ? [...new Set([...profile.stickers, ...newStickers])]
        : profile.stickers,
    });
    voice.stop();
    router.replace('/(tabs)' as any);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            voice.stop();
            router.back();
          }}
          style={styles.backBtn}
        >
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Паттерны</Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.progressRow}>
        {patterns.map((p, i) => (
          <View
            key={p.id}
            style={[
              styles.progressDot,
              i === stepIdx && styles.progressDotCurrent,
              states[i].result?.ok && styles.progressDotDone,
            ]}
          >
            <Text style={styles.progressDotEmoji}>{p.emoji}</Text>
          </View>
        ))}
      </View>

      <View style={styles.mascotRow}>
        <Mascot
          isSpeaking={voice.isSpeaking}
          emotion={phase === 'sing' ? 'singing' : 'happy'}
          size={56}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.patternTitle}>
            {current.emoji} {current.title}
          </Text>
          <Text style={styles.patternHint}>{current.longDesc}</Text>
        </View>
      </View>

      <View style={styles.ballWrap}>
        <PitchBall
          targetMidi={current.notes[0]}
          currentMidi={phase === 'sing' ? pitch?.midi ?? null : null}
          matchLevel={phase === 'sing' && pitch ? 'close' : 'idle'}
          isListening={phase === 'sing' && isListening}
          targetLabel={current.visualHint}
          targetEmoji={current.emoji}
          height={260}
          rangeMin={Math.min(...current.notes) - 6}
          rangeMax={Math.max(...current.notes) + 6}
        />
      </View>

      {phase !== 'sing' && phase !== 'result' && (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionBtnSecondary]}
            onPress={playReference}
            disabled={phase === 'listen'}
          >
            <Text style={styles.actionBtnText}>
              {phase === 'listen' ? '🔊 Играю...' : '🔊 Послушать'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={beginSing}>
            <Text style={styles.actionBtnText}>🎙 Спой!</Text>
          </TouchableOpacity>
        </View>
      )}

      {phase === 'sing' && (
        <View style={styles.recordCard}>
          <Text style={styles.recordTitle}>Пой сейчас 🎤</Text>
          <View style={styles.progressBarOuter}>
            <View
              style={[
                styles.progressBarInner,
                { width: `${Math.round(recordingProgress * 100)}%` as any },
              ]}
            />
          </View>
          <TouchableOpacity style={styles.stopBtn} onPress={finishRecord}>
            <Text style={styles.stopBtnText}>Готово</Text>
          </TouchableOpacity>
        </View>
      )}

      {phase === 'result' && currentState.result && (
        <View
          style={[
            styles.resultCard,
            { borderColor: currentState.result.ok ? '#2ECC7188' : '#F39C1288' },
          ]}
        >
          <Text style={styles.resultTitle}>
            {currentState.result.ok ? '🌟 Получилось!' : '🙂 Почти'}
          </Text>
          <Text style={styles.resultFeedback}>{currentState.result.feedback}</Text>
          <View style={styles.starsRow}>
            {[1, 2, 3].map(i => (
              <Text
                key={i}
                style={[styles.star, { opacity: i <= currentState.bestStars ? 1 : 0.2 }]}
              >
                ⭐
              </Text>
            ))}
          </View>
          <View style={styles.resultActions}>
            <TouchableOpacity style={[styles.actionBtn, styles.actionBtnSecondary]} onPress={retry}>
              <Text style={styles.actionBtnText}>↻ Ещё раз</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionBtn} onPress={goNext}>
              <Text style={styles.actionBtnText}>
                {stepIdx + 1 >= patterns.length ? 'На главную 🏠' : 'Дальше →'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    padding: 8,
    width: 40,
  },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: {
    flex: 1,
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: 6,
  },
  progressDot: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#16213E',
    borderWidth: 2,
    borderColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressDotCurrent: {
    borderColor: '#FFD700',
    backgroundColor: '#3A2F0A',
  },
  progressDotDone: {
    borderColor: '#2ECC71',
    backgroundColor: '#1F3A2A',
  },
  progressDotEmoji: { fontSize: 22 },
  mascotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  patternTitle: { color: '#FFD700', fontSize: 18, fontWeight: '800' },
  patternHint: { color: '#FFF', fontSize: 13, fontWeight: '600', marginTop: 2 },
  ballWrap: {
    alignItems: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
  },
  actionBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingHorizontal: 24,
    paddingVertical: 14,
    minWidth: 140,
    alignItems: 'center',
  },
  actionBtnSecondary: {
    backgroundColor: '#16213E',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  actionBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  recordCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E9456066',
  },
  recordTitle: { color: '#E94560', fontSize: 18, fontWeight: '800' },
  progressBarOuter: {
    width: '100%',
    height: 14,
    borderRadius: 7,
    backgroundColor: '#0F1A2E',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  progressBarInner: {
    height: '100%',
    backgroundColor: '#E94560',
    minWidth: 4,
  },
  stopBtn: {
    backgroundColor: '#2ECC71',
    borderRadius: 50,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  stopBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  resultCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    gap: 10,
    borderWidth: 2,
  },
  resultTitle: { color: '#FFD700', fontSize: 22, fontWeight: '800' },
  resultFeedback: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  starsRow: { flexDirection: 'row', gap: 4 },
  star: { fontSize: 28 },
  resultActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
