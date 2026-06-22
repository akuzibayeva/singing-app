import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { PitchBall } from '@/components/PitchBall';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { pitchDelta } from '@/utils/pitchMatch';

// Фаза 1.3 README — гармония в два голоса. Приложение играет базовую ноту,
// ребёнок поёт другую — на выбранный интервал выше. Для пения в один голос
// (unison) мик может ловить эхо динамика, поэтому echoCancellation=true
// в useAudioPitch обязателен (он уже включён).

type IntervalId = 'unison' | 'third' | 'fifth' | 'octave';

interface IntervalDef {
  id: IntervalId;
  emoji: string;
  label: string;
  semis: number;
  hint: string;
  praise: string;
}

const INTERVALS: IntervalDef[] = [
  { id: 'unison', emoji: '🟢', label: 'Унисон', semis: 0, hint: 'Та же нота, что и я', praise: 'Мы поём вместе!' },
  { id: 'third', emoji: '🌈', label: 'Терция', semis: 4, hint: 'Чуть выше — на 3 ступеньки', praise: 'Какая красивая терция!' },
  { id: 'fifth', emoji: '⭐', label: 'Квинта', semis: 7, hint: 'Ещё выше — на 5 ступенек', praise: 'Звучим как звезды!' },
  { id: 'octave', emoji: '🚀', label: 'Октава', semis: 12, hint: 'На целую октаву выше', praise: 'Высоко-высоко!' },
];

const SESSION_MS = 6000;
const HIT_TOL = 1.2;

function pickBaseMidi(range: { lowMidi: number; highMidi: number } | null): number {
  // Базовая нота должна быть достаточно низкой, чтобы ребёнок мог взять
  // октаву сверху. Берём низ диапазона + 2 полутона, либо C4 (60).
  if (!range) return 60;
  return Math.max(range.lowMidi + 2, 55);
}

type Phase = 'idle' | 'playing' | 'result';

export default function HarmonyScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const player = useVoicePlayer('voice_oohs');
  const baseMidi = useMemo(() => pickBaseMidi(profile.vocalRange), [profile.vocalRange]);

  const [intervalId, setIntervalId] = useState<IntervalId>('unison');
  const interval = INTERVALS.find(i => i.id === intervalId)!;
  const targetMidi = baseMidi + interval.semis;

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  useEffect(() => {
    player.preload();
  }, []);

  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [hitMs, setHitMs] = useState(0);
  const [totalHit, setTotalHit] = useState<{ ms: number; ok: boolean } | null>(null);
  const greetedRef = useRef(false);
  const phaseRef = useRef<Phase>('idle');
  phaseRef.current = phase;
  const sessionStartRef = useRef(0);
  const hitMsRef = useRef(0);
  const lastTickRef = useRef(0);
  const playIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const handlePitch = useCallback(
    (p: PitchData | null) => {
      if (phaseRef.current !== 'playing') return;
      const now = Date.now();
      const dt = lastTickRef.current ? now - lastTickRef.current : 0;
      lastTickRef.current = now;
      if (p && Math.abs(pitchDelta(p.midi, targetMidi)) <= HIT_TOL) {
        hitMsRef.current += dt;
        setHitMs(hitMsRef.current);
      }
    },
    [targetMidi],
  );

  const { isListening, pitch, start, stop } = useAudioPitch(handlePitch);

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          'Я буду петь одну ноту, а ты — другую. Послушаем, как красиво вместе!',
          { rate: 0.95 },
        ),
      500,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Когда меняем интервал — останавливаем сессию, сбрасываем И возвращаем
  // фазу в idle, иначе кнопка «Начать дуэт» не появится снова.
  useEffect(() => {
    if (phase !== 'idle') {
      stopSession();
    }
    setPhase('idle');
    phaseRef.current = 'idle';
    setHitMs(0);
    setTotalHit(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalId]);

  const stopSession = useCallback(() => {
    if (playIntervalRef.current) {
      clearInterval(playIntervalRef.current);
      playIntervalRef.current = null;
    }
    if (isListening) stop();
  }, [isListening, stop]);

  // Прогресс и автостоп сессии.
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => {
      const elapsed = Date.now() - sessionStartRef.current;
      setProgress(Math.min(1, elapsed / SESSION_MS));
      if (elapsed >= SESSION_MS) {
        clearInterval(id);
        finish();
      }
    }, 80);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const beginSession = useCallback(async () => {
    voice.stop();
    sessionStartRef.current = Date.now();
    hitMsRef.current = 0;
    lastTickRef.current = 0;
    setHitMs(0);
    setProgress(0);
    setTotalHit(null);
    setPhase('playing');
    phaseRef.current = 'playing';
    if (!isListening) await start();
    // Soundfont API не умеет loop — повторяем базовую ноту каждые 1.8 сек.
    player.play(baseMidi, 2.0);
    playIntervalRef.current = setInterval(() => {
      player.play(baseMidi, 2.0);
    }, 1800);
  }, [baseMidi, isListening, player, start, voice]);

  const finish = useCallback(() => {
    stopSession();
    const ratio = hitMsRef.current / SESSION_MS;
    const ok = ratio >= 0.4;
    setTotalHit({ ms: hitMsRef.current, ok });
    setPhase('result');
    phaseRef.current = 'result';
    setTimeout(
      () =>
        voice.speak(
          ok ? interval.praise : 'Попробуй ещё раз — слушай мою ноту и пой выше.',
          { rate: 0.95, pitch: ok ? 1.25 : 1.0 },
        ),
      300,
    );
  }, [interval, stopSession, voice]);

  // На размонтировании останавливаем всё.
  useEffect(() => {
    return () => {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current);
    };
  }, []);

  const retry = () => {
    setPhase('idle');
    phaseRef.current = 'idle';
    setProgress(0);
    setHitMs(0);
    setTotalHit(null);
  };

  const hitSec = (hitMs / 1000).toFixed(1);
  const hitColor = totalHit?.ok ? '#2ECC71' : '#F39C12';

  // Когда ребёнок реально поёт «в гармонию» — карточка светится радугой.
  const currentOnTarget =
    phase === 'playing' && pitch && Math.abs(pitchDelta(pitch.midi, targetMidi)) <= HIT_TOL;

  const trackerStickerEarned = profile.stickers.includes('harmony-first');

  const finishToHome = () => {
    voice.stop();
    stopSession();
    const newStickers: string[] = [];
    if (totalHit?.ok && !trackerStickerEarned) newStickers.push('harmony-first');
    if (newStickers.length) {
      update({ stickers: [...new Set([...profile.stickers, ...newStickers])] });
    }
    router.replace('/(tabs)' as any);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            voice.stop();
            stopSession();
            router.back();
          }}
          style={styles.backBtn}
        >
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Гармония</Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.mascotRow}>
        <Mascot
          isSpeaking={voice.isSpeaking}
          emotion={phase === 'playing' ? 'singing' : 'happy'}
          size={56}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>Поём в два голоса 🎶</Text>
          <Text style={styles.heroSub}>{interval.hint}</Text>
        </View>
      </View>

      <View style={styles.tabsRow}>
        {INTERVALS.map(i => (
          <TouchableOpacity
            key={i.id}
            onPress={() => setIntervalId(i.id)}
            style={[styles.tab, intervalId === i.id && styles.tabActive]}
          >
            <Text style={styles.tabEmoji}>{i.emoji}</Text>
            <Text style={[styles.tabLabel, intervalId === i.id && styles.tabLabelActive]}>
              {i.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View
        style={[
          styles.rainbowFrame,
          currentOnTarget && styles.rainbowFrameActive,
        ]}
      >
        <PitchBall
          targetMidi={targetMidi}
          currentMidi={phase === 'playing' ? pitch?.midi ?? null : null}
          matchLevel={currentOnTarget ? 'hit' : phase === 'playing' && pitch ? 'close' : 'idle'}
          isListening={phase === 'playing' && isListening}
          targetLabel={`Ты: ${interval.label}`}
          targetEmoji="🧒"
          height={280}
          rangeMin={Math.min(baseMidi, targetMidi) - 4}
          rangeMax={Math.max(baseMidi, targetMidi) + 4}
          hitTolerance={HIT_TOL}
          closeTolerance={HIT_TOL + 1.4}
        />
        {/* Линия «нота приложения» — рисуется поверх ball, рядом с targetLine. */}
        <View
          pointerEvents="none"
          style={[
            styles.appNoteTag,
            {
              top:
                14 +
                (1 -
                  (baseMidi - (Math.min(baseMidi, targetMidi) - 4)) /
                    (Math.max(baseMidi, targetMidi) + 4 - (Math.min(baseMidi, targetMidi) - 4))) *
                  280,
            },
          ]}
        >
          <Text style={styles.appNoteTagText}>🎤 Я: база</Text>
        </View>
      </View>

      {phase === 'playing' && (
        <View style={styles.recordCard}>
          <View style={styles.progressBarOuter}>
            <View
              style={[
                styles.progressBarInner,
                { width: `${Math.round(progress * 100)}%` as any },
              ]}
            />
          </View>
          <Text style={styles.timerText}>
            В гармонии: <Text style={{ color: '#2ECC71', fontWeight: '800' }}>{hitSec}с</Text>
          </Text>
        </View>
      )}

      {phase === 'result' && totalHit && (
        <View style={[styles.resultCard, { borderColor: hitColor + '88' }]}>
          <Text style={styles.resultTitle}>
            {totalHit.ok ? '🌈 Красиво!' : '🙂 Почти'}
          </Text>
          <Text style={styles.resultSub}>
            В гармонии {(totalHit.ms / 1000).toFixed(1)} из {(SESSION_MS / 1000).toFixed(0)} сек
          </Text>
          <View style={styles.actionsRow}>
            <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={retry}>
              <Text style={styles.btnText}>↻ Ещё раз</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btn} onPress={finishToHome}>
              <Text style={styles.btnText}>🏠 Готово</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {(phase === 'idle' || phase === 'result') && (
        <TouchableOpacity style={styles.btn} onPress={beginSession}>
          <Text style={styles.btnText}>▶ Начать дуэт</Text>
        </TouchableOpacity>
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
  heroTitle: { color: '#FFD700', fontSize: 17, fontWeight: '800' },
  heroSub: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 2 },
  tabsRow: {
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'space-between',
  },
  tab: {
    flex: 1,
    backgroundColor: '#16213E',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 2,
  },
  tabActive: { backgroundColor: '#3A2F0A', borderColor: '#FFD700' },
  tabEmoji: { fontSize: 18 },
  tabLabel: { color: '#888', fontSize: 11, fontWeight: '700' },
  tabLabelActive: { color: '#FFD700' },
  rainbowFrame: {
    borderRadius: 18,
    padding: 4,
    backgroundColor: '#2A2A4A',
    position: 'relative',
  },
  rainbowFrameActive: {
    backgroundColor: '#9B59B6',
    // Псевдо-радуга: меняем фон + добавим shadow.
    shadowColor: '#FF00FF',
    shadowOpacity: 0.6,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 0 },
  },
  appNoteTag: {
    position: 'absolute',
    left: 14,
    backgroundColor: '#3498DB22',
    borderColor: '#3498DB99',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  appNoteTagText: { color: '#3498DB', fontSize: 12, fontWeight: '700' },
  recordCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    alignItems: 'center',
  },
  progressBarOuter: {
    width: '100%', height: 10, borderRadius: 5,
    backgroundColor: '#0F1A2E', overflow: 'hidden',
    borderWidth: 1, borderColor: '#2A2A4A',
  },
  progressBarInner: { height: '100%', backgroundColor: '#9B59B6', minWidth: 4 },
  timerText: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  resultCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    gap: 10,
    borderWidth: 2,
  },
  resultTitle: { color: '#FFD700', fontSize: 22, fontWeight: '800' },
  resultSub: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  actionsRow: {
    flexDirection: 'row', gap: 10, justifyContent: 'center', flexWrap: 'wrap',
  },
  btn: {
    backgroundColor: '#E94560', borderRadius: 50,
    paddingHorizontal: 22, paddingVertical: 12,
    minWidth: 140, alignItems: 'center', alignSelf: 'center',
  },
  btnSecondary: {
    backgroundColor: '#16213E', borderWidth: 1, borderColor: '#2A2A4A',
  },
  btnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
});
