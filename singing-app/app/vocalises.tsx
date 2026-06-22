import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { Mascot } from '@/components/Mascot';
import { PitchBall } from '@/components/PitchBall';
import { PointingHand } from '@/components/PointingHand';
import { StoryIntro } from '@/components/StoryIntro';
import { useMoodDetector } from '@/hooks/useMoodDetector';
import { VOCALISES, type Vocalise } from '@/constants/vocalises';
import { classifyPitch, transposeToRange } from '@/utils/pitchMatch';

type Phase = 'idle' | 'demo' | 'sing' | 'finished';

// Демо: ровные ноты по 700 мс. Поющий режим: даём по 1.6 сек на ноту,
// зачёт — если удержал в hit-зоне ~350 мс суммарно (это ≈ 20 фреймов pitchy).
const DEMO_MS_PER_NOTE = 700;
const SING_MS_PER_NOTE = 1600;
const HIT_FRAMES_REQUIRED = 12;

export default function VocalisesScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const player = useVoicePlayer('acoustic_grand_piano');
  const sfx = useSoundEffects();

  const [vocaliseId, setVocaliseId] = useState<string>(VOCALISES[0].id);
  const vocalise: Vocalise = useMemo(
    () => VOCALISES.find(v => v.id === vocaliseId) ?? VOCALISES[0],
    [vocaliseId],
  );

  // Под диапазон ребёнка сдвигаем октавами. Если диапазона нет — просто базовая.
  const targetMidis: number[] = useMemo(() => {
    const raw = vocalise.steps.map(s => ({ midi: vocalise.baseMidi + s.midiOffset }));
    return transposeToRange(raw, profile.vocalRange).map(n => n.midi);
  }, [vocalise, profile.vocalRange]);

  const [phase, setPhase] = useState<Phase>('idle');
  const [stepIndex, setStepIndex] = useState<number>(-1);
  const [hits, setHits] = useState<boolean[]>([]);

  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchedFramesRef = useRef(0);
  // Параллельно с state держим в ref, чтобы handlePitch (стабильный) видел свежее.
  const phaseRef = useRef<Phase>('idle');
  const stepIndexRef = useRef<number>(-1);
  const targetMidisRef = useRef<number[]>(targetMidis);
  targetMidisRef.current = targetMidis;
  phaseRef.current = phase;
  stepIndexRef.current = stepIndex;

  // Мини-история перед распевками (Фаза 3.1).
  const [introDone, setIntroDone] = useState(false);

  // Фаза 2.5: распознавание настроения по голосу. Запускаем один раз в день,
  // данные собираются на любом фрейме pitch (демо или пение). Результат
  // сохраняем в профиль — баннер на главной карте подхватит.
  const todayStr = new Date().toISOString().slice(0, 10);
  const moodNeeded = profile.moodToday?.date !== todayStr;
  const moodDetector = useMoodDetector({
    onComplete: result => {
      update({ moodToday: { date: todayStr, mood: result.mood } });
    },
  });
  const moodStartedRef = useRef(false);

  const greetedRef = useRef(false);
  useEffect(() => {
    // Прелоад soundfont не зависит от интро — пусть грузится в фоне.
    player.preload();
    return () => {
      voice.stop();
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, []);
  useEffect(() => {
    if (!introDone) return;
    if (greetedRef.current) return;
    greetedRef.current = true;
    // Без setTimeout — iPhone Safari теряет user-gesture context при задержке
    // и обрывает речь, ребёнок ничего не слышит.
    voice.speak(
      'Это распевки. Сначала послушай — потом спой за мной. Это разогревает голос!',
      { rate: 0.95 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introDone]);

  const clearAdvance = useCallback(() => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  const finishSing = useCallback(
    (finalHits: boolean[]) => {
      clearAdvance();
      pitch.stop();
      setPhase('finished');
      phaseRef.current = 'finished';
      setStepIndex(-1);
      stepIndexRef.current = -1;
      matchedFramesRef.current = 0;
      const hitCount = finalHits.filter(Boolean).length;
      if (hitCount === finalHits.length) {
        sfx.fanfare();
        voice.speak('Идеально! Все ноты — точно в цель!', { rate: 0.95 });
      } else if (hitCount >= Math.ceil(finalHits.length / 2)) {
        sfx.cheer();
        voice.speak('Здорово! Большинство нот ты поймала.', { rate: 0.95 });
      } else {
        sfx.ding();
        voice.speak('Молодец, что попробовала! Можно ещё разок — становится легче.', {
          rate: 0.95,
        });
      }
      // Стикер за первое прохождение распевки.
      if (!profile.stickers.includes('vocalise-first')) {
        update({
          stickers: [...profile.stickers, 'vocalise-first'],
          totalStars: profile.totalStars + 3,
        });
      }
    },
    [clearAdvance, profile.stickers, profile.totalStars, sfx, update, voice],
  );

  // Один общий «двигатель» сценария пения. Переход на следующую ступень или финал.
  const advanceStep = useCallback(
    (currentHits: boolean[]) => {
      clearAdvance();
      const next = stepIndexRef.current + 1;
      if (next >= targetMidisRef.current.length) {
        finishSing(currentHits);
        return;
      }
      matchedFramesRef.current = 0;
      setStepIndex(next);
      stepIndexRef.current = next;
      advanceTimerRef.current = setTimeout(() => {
        // Таймаут — ребёнок не поймал ноту вовремя. Запоминаем как miss и идём дальше.
        const updated = currentHits.slice();
        if (updated[next] !== true) updated[next] = false;
        setHits(updated);
        advanceStep(updated);
      }, SING_MS_PER_NOTE);
    },
    [clearAdvance, finishSing],
  );

  const handlePitch = useCallback(
    (p: PitchData | null) => {
      // Mood-детектор питается ВСЕМИ фреймами, не только во время «sing».
      // Так первая распевка засчитается как «утренняя проба голоса».
      moodDetector.feed(p);
      if (phaseRef.current !== 'sing') return;
      const idx = stepIndexRef.current;
      if (idx < 0) return;
      const target = targetMidisRef.current[idx];
      const match = classifyPitch(p?.midi ?? null, target);
      if (match === 'hit') {
        matchedFramesRef.current += 1;
        if (matchedFramesRef.current >= HIT_FRAMES_REQUIRED) {
          // Поймал! Сразу гасим таймер таймаута — иначе он может стрельнуть
          // между нашим scheduleAdvance и реальным переходом и сбить индекс.
          matchedFramesRef.current = 0;
          clearAdvance();
          setHits(prev => {
            const updated = prev.slice();
            updated[idx] = true;
            setTimeout(() => advanceStep(updated), 0);
            return updated;
          });
        }
      } else {
        // Сброс счётчика только при чёткой потере (не «close» — даём шанс).
        if (match === 'miss' || match === 'idle') matchedFramesRef.current = 0;
      }
    },
    [advanceStep, clearAdvance],
  );

  const pitch = useAudioPitch(handlePitch);

  // Стартуем mood-окно один раз за заход — только если сегодня ещё не
  // определялось. Привязываемся к включению микрофона, чтобы не считать тишину.
  useEffect(() => {
    if (!pitch.isListening) return;
    if (moodStartedRef.current) return;
    if (!moodNeeded) return;
    moodStartedRef.current = true;
    moodDetector.start();
  }, [pitch.isListening, moodNeeded, moodDetector]);

  const playDemo = useCallback(async () => {
    voice.stop();
    setPhase('demo');
    phaseRef.current = 'demo';
    setHits(targetMidis.map(() => false));
    setStepIndex(0);
    stepIndexRef.current = 0;
    await player.preload();
    // Последовательно играем все ноты. Не используем for-await, чтобы можно
    // было выйти, если ребёнок переключит распевку.
    for (let i = 0; i < targetMidis.length; i++) {
      if (phaseRef.current !== 'demo') return;
      setStepIndex(i);
      stepIndexRef.current = i;
      player.play(targetMidis[i], DEMO_MS_PER_NOTE / 1000);
      await new Promise(r => setTimeout(r, DEMO_MS_PER_NOTE));
    }
    if (phaseRef.current !== 'demo') return;
    setPhase('idle');
    phaseRef.current = 'idle';
    setStepIndex(-1);
    stepIndexRef.current = -1;
    voice.speak('А теперь ты! Включи микрофон и нажми «Спой со мной».', { rate: 0.95 });
  }, [player, targetMidis, voice]);

  const startSing = useCallback(async () => {
    voice.stop();
    if (!pitch.isListening) await pitch.start();
    setHits(targetMidis.map(() => false));
    setPhase('sing');
    phaseRef.current = 'sing';
    stepIndexRef.current = -1;
    matchedFramesRef.current = 0;
    advanceStep(targetMidis.map(() => false));
  }, [advanceStep, pitch, targetMidis, voice]);

  const stopSing = useCallback(() => {
    clearAdvance();
    pitch.stop();
    setPhase('idle');
    phaseRef.current = 'idle';
    setStepIndex(-1);
    stepIndexRef.current = -1;
    matchedFramesRef.current = 0;
  }, [clearAdvance, pitch]);

  const exit = useCallback(() => {
    clearAdvance();
    voice.stop();
    pitch.stop();
    router.back();
  }, [clearAdvance, pitch, voice]);

  // При смене распевки сбрасываем всё.
  const switchVocalise = useCallback(
    (id: string) => {
      clearAdvance();
      pitch.stop();
      setVocaliseId(id);
      setPhase('idle');
      phaseRef.current = 'idle';
      setStepIndex(-1);
      stepIndexRef.current = -1;
      setHits([]);
      matchedFramesRef.current = 0;
    },
    [clearAdvance, pitch],
  );

  const currentTarget = stepIndex >= 0 ? targetMidis[stepIndex] : targetMidis[0];
  const matchLevel =
    phase === 'sing' && stepIndex >= 0
      ? classifyPitch(pitch.pitch?.midi ?? null, currentTarget)
      : 'idle';
  const currentSyllable =
    stepIndex >= 0 && stepIndex < vocalise.steps.length
      ? vocalise.steps[stepIndex].syllable
      : '';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <StoryIntro introId="vocalises" onDone={() => setIntroDone(true)} />
      <View style={styles.header}>
        <TouchableOpacity onPress={exit} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Распевки</Text>
        <View style={{ width: 36 }} />
      </View>

      <Mascot
        isSpeaking={voice.isSpeaking}
        emotion={phase === 'sing' || phase === 'demo' ? 'singing' : phase === 'finished' ? 'cheering' : 'idle'}
        size={64}
      />

      <View style={styles.vocSwitch}>
        {VOCALISES.map(v => (
          <TouchableOpacity
            key={v.id}
            onPress={() => switchVocalise(v.id)}
            style={[styles.vocChip, v.id === vocaliseId && styles.vocChipActive]}
          >
            <Text style={styles.vocChipEmoji}>{v.emoji}</Text>
            <Text style={[styles.vocChipText, v.id === vocaliseId && styles.vocChipTextActive]}>
              {v.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.descText}>{vocalise.description}</Text>

      <View style={styles.syllableRow}>
        {vocalise.steps.map((s, i) => {
          const isCurrent = i === stepIndex;
          const isHit = hits[i] === true;
          const isPast = stepIndex >= 0 && i < stepIndex;
          return (
            <View
              key={i}
              style={[
                styles.syllableChip,
                isCurrent && styles.syllableChipCurrent,
                isHit && styles.syllableChipHit,
                isPast && !isHit && styles.syllableChipMiss,
              ]}
            >
              <Text style={[styles.syllableText, isCurrent && styles.syllableTextCurrent]}>
                {s.syllable}
              </Text>
            </View>
          );
        })}
      </View>

      <PitchBall
        targetMidi={currentTarget}
        currentMidi={pitch.pitch?.midi ?? null}
        matchLevel={matchLevel}
        isListening={pitch.isListening}
        targetLabel={currentSyllable}
        targetEmoji="🎵"
        height={240}
        rangeMin={Math.min(...targetMidis) - 6}
        rangeMax={Math.max(...targetMidis) + 6}
      />

      {pitch.error && <Text style={styles.errorText}>{pitch.error}</Text>}

      <View style={styles.controls}>
        {phase !== 'sing' && (
          <View style={styles.btnWrap}>
            {phase === 'idle' && stepIndex === -1 && !pitch.isListening && (
              <PointingHand direction="right" size={26} />
            )}
            <TouchableOpacity
              style={[styles.button, styles.buttonListen, phase === 'demo' && styles.buttonDisabled]}
              disabled={phase === 'demo'}
              onPress={playDemo}
            >
              <Text style={styles.buttonText}>
                {phase === 'demo' ? '♪ Играет...' : '🔊 Послушай'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
        {phase !== 'sing' ? (
          <TouchableOpacity style={[styles.button, styles.buttonSing]} onPress={startSing}>
            <Text style={styles.buttonText}>🎤 Спой со мной</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.button, styles.buttonStop]} onPress={stopSing}>
            <Text style={styles.buttonText}>■ Стоп</Text>
          </TouchableOpacity>
        )}
      </View>

      {phase === 'finished' && (
        <View style={styles.resultCard}>
          <Text style={styles.resultEmoji}>
            {hits.filter(Boolean).length === hits.length
              ? '🌟'
              : hits.filter(Boolean).length >= Math.ceil(hits.length / 2)
                ? '👍'
                : '💪'}
          </Text>
          <Text style={styles.resultText}>
            Поймала {hits.filter(Boolean).length} из {hits.length}
          </Text>
        </View>
      )}

      {player.loading && <Text style={styles.smallText}>Готовлю инструмент…</Text>}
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
    alignItems: 'center',
    gap: 12,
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
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  vocSwitch: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  vocChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16213E',
    borderRadius: 50,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 2,
    borderColor: '#2A2A4A',
  },
  vocChipActive: {
    borderColor: '#FFD700',
    backgroundColor: '#2A2A4A',
  },
  vocChipEmoji: { fontSize: 18 },
  vocChipText: { color: '#AAA', fontSize: 13, fontWeight: '600' },
  vocChipTextActive: { color: '#FFD700' },
  descText: {
    color: '#888',
    fontSize: 12,
  },
  syllableRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  syllableChip: {
    minWidth: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#16213E',
    borderWidth: 1,
    borderColor: '#2A2A4A',
    alignItems: 'center',
  },
  syllableChipCurrent: {
    backgroundColor: '#E94560',
    borderColor: '#E94560',
    transform: [{ scale: 1.15 }],
  },
  syllableChipHit: {
    backgroundColor: '#1F6A3D',
    borderColor: '#2ECC7188',
  },
  syllableChipMiss: {
    backgroundColor: '#3A1F1F',
    borderColor: '#E7445544',
  },
  syllableText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  syllableTextCurrent: {
    color: '#FFF',
  },
  errorText: {
    color: '#E94560',
    fontSize: 13,
    textAlign: 'center',
  },
  controls: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  btnWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  button: {
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 50,
  },
  buttonListen: { backgroundColor: '#3498DB' },
  buttonSing: { backgroundColor: '#E94560' },
  buttonStop: { backgroundColor: '#B0344A' },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  resultCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#FFD70066',
  },
  resultEmoji: { fontSize: 40 },
  resultText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  smallText: {
    color: '#888',
    fontSize: 12,
    fontStyle: 'italic',
  },
});
