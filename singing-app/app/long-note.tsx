import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { PitchBall } from '@/components/PitchBall';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { pitchDelta } from '@/utils/pitchMatch';

// Фаза 1.5 README — тренировочное упражнение «длинная нота». Маскот считает
// секунды, ребёнок видит рекорд и стремится его побить. Удержание ноты
// напрямую связано с правильным дыханием — мостик к экрану breathing.

// Чуть шире, чем в lesson (0.7) — голос дрейфует на длинных нотах.
const HIT_TOL = 1.5;
const MAX_SECONDS = 12;
// Допустимая «провисание» — pitch ушёл, но мы не сбрасываем сразу. Это даёт
// ребёнку шанс короткого вдоха или микро-провала тона без обнуления.
const SLIP_MS = 700;

type Phase = 'idle' | 'singing' | 'done';

function pickTargetMidi(range: { lowMidi: number; highMidi: number } | null): number {
  // Удобная нота в середине диапазона. Без vocalRange — A4 (69).
  if (!range) return 69;
  return Math.round((range.lowMidi + range.highMidi) / 2);
}

export default function LongNoteScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const sfx = useSoundEffects();
  const player = useVoicePlayer('choir_aahs');

  const targetMidi = useMemo(() => pickTargetMidi(profile.vocalRange), [profile.vocalRange]);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  useEffect(() => {
    player.preload();
  }, []);

  const [phase, setPhase] = useState<Phase>('idle');
  const [secondsHeld, setSecondsHeld] = useState(0);
  const [lastResult, setLastResult] = useState<number>(0);
  const [newRecord, setNewRecord] = useState(false);
  const greetedRef = useRef(false);

  const holdStartRef = useRef<number | null>(null);
  const offSinceRef = useRef<number | null>(null);
  const phaseRef = useRef<Phase>('idle');
  phaseRef.current = phase;

  const ringAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          'Сейчас будем тянуть длинную ноту. Послушай и спой "А-а-а" как можно дольше!',
          { rate: 0.95 },
        ),
      500,
    );
    return () => clearTimeout(t);
    // Deps пустые: `voice` нестабилен, перезапуск этого эффекта прерывал бы
    // setTimeout до того, как сработает speak — маскот молчал бы.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePitch = useCallback(
    (p: PitchData | null) => {
      if (phaseRef.current !== 'singing') return;
      const onTarget = p !== null && Math.abs(pitchDelta(p.midi, targetMidi)) <= HIT_TOL;
      if (onTarget) {
        offSinceRef.current = null;
        if (holdStartRef.current === null) holdStartRef.current = Date.now();
      } else {
        // Не сбрасываем сразу — даём окно SLIP_MS на короткий промах/вдох.
        if (offSinceRef.current === null) offSinceRef.current = Date.now();
      }
    },
    [targetMidi],
  );

  const { isListening, pitch, start, stop } = useAudioPitch(handlePitch);

  // Главный счётчик секунд + анимация кольца + проверка стопа.
  useEffect(() => {
    if (phase !== 'singing') return;
    const id = setInterval(() => {
      if (holdStartRef.current === null) {
        setSecondsHeld(0);
        ringAnim.setValue(0);
        return;
      }
      const elapsed = (Date.now() - holdStartRef.current) / 1000;
      setSecondsHeld(elapsed);
      Animated.timing(ringAnim, {
        toValue: Math.min(1, elapsed / MAX_SECONDS),
        duration: 80,
        easing: Easing.linear,
        useNativeDriver: false,
      }).start();

      // Слишком долго вне тона — фиксируем результат.
      if (offSinceRef.current !== null && Date.now() - offSinceRef.current > SLIP_MS) {
        finish(elapsed);
        return;
      }
      // Достигли предела — фиксируем как успех.
      if (elapsed >= MAX_SECONDS) {
        finish(MAX_SECONDS);
      }
    }, 80);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const finish = useCallback(
    (heldSec: number) => {
      const sec = Math.round(heldSec * 10) / 10;
      setLastResult(sec);
      setPhase('done');
      phaseRef.current = 'done';
      stop();

      const prev = profile.bestLongNoteSec ?? 0;
      const isRecord = sec > prev;
      setNewRecord(isRecord);

      const newStickers: string[] = [];
      if (sec >= 5 && !profile.stickers.includes('long-5sec')) newStickers.push('long-5sec');
      if (sec >= 10 && !profile.stickers.includes('long-10sec')) newStickers.push('long-10sec');

      const updates: Partial<typeof profile> = {};
      if (isRecord) updates.bestLongNoteSec = sec;
      if (newStickers.length) {
        updates.stickers = [...new Set([...profile.stickers, ...newStickers])];
      }
      if (Object.keys(updates).length) update(updates);

      sfx.ding();
      // Считает медленно вслух — для маленьких. Округление в сторону пола, чтобы
      // не говорить «пять с половиной» — это сложно для 5-летки.
      const whole = Math.floor(sec);
      const phrase = isRecord
        ? `Новый рекорд! ${whole} секунд!`
        : whole >= 5
          ? `Молодец! ${whole} секунд!`
          : whole >= 2
            ? `${whole} секунд. Попробуй ещё чуть дольше!`
            : 'Попробуй спеть подольше!';
      // Без setTimeout — iPhone Safari теряет user-gesture при задержке.
      voice.speak(phrase, { rate: 0.95, pitch: 1.25 });
    },
    [profile, sfx, stop, update, voice],
  );

  const beginAttempt = useCallback(async () => {
    voice.stop();
    setPhase('singing');
    phaseRef.current = 'singing';
    setSecondsHeld(0);
    setNewRecord(false);
    ringAnim.setValue(0);
    holdStartRef.current = null;
    offSinceRef.current = null;
    // Короткий эталон, чтобы было «куда петь».
    player.play(targetMidi, 1.4);
    setTimeout(async () => {
      if (!isListening) await start();
    }, 1200);
  }, [isListening, player, ringAnim, start, targetMidi, voice]);

  const retry = () => {
    setPhase('idle');
    phaseRef.current = 'idle';
    setSecondsHeld(0);
  };

  const ringPct = ringAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const best = profile.bestLongNoteSec ?? 0;
  const displaySec = phase === 'done' ? lastResult : secondsHeld;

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
        <Text style={styles.headerTitle}>Длинная нота</Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.mascotRow}>
        <Mascot
          isSpeaking={voice.isSpeaking}
          emotion={phase === 'singing' ? 'singing' : 'happy'}
          size={56}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>Тяни ноту А-А-А</Text>
          <Text style={styles.heroSub}>Дыхание ровное, как у дракона 🐉</Text>
        </View>
        <View style={styles.bestPill}>
          <Text style={styles.bestPillLabel}>Рекорд</Text>
          <Text style={styles.bestPillValue}>{best.toFixed(1)}с</Text>
        </View>
      </View>

      <View style={styles.ballWrap}>
        <PitchBall
          targetMidi={targetMidi}
          currentMidi={phase === 'singing' ? pitch?.midi ?? null : null}
          matchLevel={
            phase === 'singing' && pitch && Math.abs(pitchDelta(pitch.midi, targetMidi)) <= HIT_TOL
              ? 'hit'
              : phase === 'singing' && pitch
                ? 'close'
                : 'idle'
          }
          isListening={phase === 'singing' && isListening}
          targetLabel="А-а-а"
          targetEmoji="🎵"
          height={240}
          rangeMin={targetMidi - 8}
          rangeMax={targetMidi + 8}
          hitTolerance={HIT_TOL}
          closeTolerance={HIT_TOL + 1.5}
        />
      </View>

      <View style={styles.counterCard}>
        <Text style={styles.counterValue}>
          {displaySec.toFixed(1)}
          <Text style={styles.counterUnit}> с</Text>
        </Text>
        <View style={styles.progressBarOuter}>
          <Animated.View style={[styles.progressBarInner, { width: ringPct as any }]} />
        </View>
        <Text style={styles.counterHint}>
          {phase === 'singing'
            ? 'Тяни! Не давай шарику упасть'
            : phase === 'done'
              ? newRecord
                ? '🏆 Новый личный рекорд!'
                : `Лучший: ${best.toFixed(1)}с`
              : `Цель — побить ${best.toFixed(1)}с`}
        </Text>
      </View>

      {phase === 'idle' && (
        <TouchableOpacity style={styles.primaryBtn} onPress={beginAttempt}>
          <Text style={styles.primaryBtnText}>▶ Попробовать</Text>
        </TouchableOpacity>
      )}
      {phase === 'singing' && (
        <TouchableOpacity
          style={[styles.primaryBtn, styles.stopBtn]}
          onPress={() => {
            const sec = holdStartRef.current ? (Date.now() - holdStartRef.current) / 1000 : 0;
            finish(sec);
          }}
        >
          <Text style={styles.primaryBtnText}>⏹ Стоп</Text>
        </TouchableOpacity>
      )}
      {phase === 'done' && (
        <View style={styles.doneRow}>
          <TouchableOpacity style={[styles.primaryBtn, styles.secondaryBtn]} onPress={retry}>
            <Text style={styles.primaryBtnText}>↻ Ещё раз</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => {
              voice.stop();
              router.replace('/(tabs)' as any);
            }}
          >
            <Text style={styles.primaryBtnText}>🏠 Готово</Text>
          </TouchableOpacity>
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
  backBtn: { padding: 8, width: 40 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: {
    flex: 1,
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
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
  heroTitle: { color: '#FFD700', fontSize: 17, fontWeight: '800' },
  heroSub: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 2 },
  bestPill: {
    backgroundColor: '#0F1A2E',
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FFD70055',
  },
  bestPillLabel: { color: '#888', fontSize: 10, fontWeight: '700' },
  bestPillValue: { color: '#FFD700', fontSize: 15, fontWeight: '800' },
  ballWrap: { alignItems: 'center' },
  counterCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  counterValue: {
    color: '#FFD700',
    fontSize: 56,
    fontWeight: '800',
    lineHeight: 60,
  },
  counterUnit: { fontSize: 22, color: '#888' },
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
    backgroundColor: '#2ECC71',
    minWidth: 2,
  },
  counterHint: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  primaryBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingVertical: 14,
    paddingHorizontal: 28,
    alignItems: 'center',
    minWidth: 160,
  },
  primaryBtnText: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  stopBtn: { backgroundColor: '#2ECC71' },
  secondaryBtn: { backgroundColor: '#16213E', borderWidth: 1, borderColor: '#2A2A4A' },
  doneRow: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
});
