import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { NotationStaff, NoteLegend } from '@/components/NotationStaff';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { NOTE_CHARACTERS, getCharacter } from '@/constants/sightSinging';
import { pitchDelta } from '@/utils/pitchMatch';

// Фаза 1.4 README — sight singing. Режим «послушай и повтори»: маскот
// показывает 3 ноты-зверюшки на стане, играет их по очереди, ребёнок
// повторяет. Захватываем pitch последовательно по таргетам.

const ROUNDS_TOTAL = 4;
const NOTES_PER_ROUND = 3;
const HIT_TOL = 1.2;
const HOLD_MS = 600;

type Phase = 'idle' | 'listen' | 'sing' | 'roundDone' | 'finished';

function pickRandomNotes(count: number): number[] {
  // Берём только из C4..G4 — самый комфортный диапазон для пения с листа.
  const pool = NOTE_CHARACTERS.filter(c => c.midi >= 60 && c.midi <= 67).map(c => c.midi);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  return out;
}

export default function SightSingingScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const player = useVoicePlayer('flute');

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  useEffect(() => {
    player.preload();
  }, []);

  const [round, setRound] = useState(0);
  const [notes, setNotes] = useState<number[]>(() => pickRandomNotes(NOTES_PER_ROUND));
  const [currentIdx, setCurrentIdx] = useState(0);
  const [done, setDone] = useState<boolean[]>(() => new Array(NOTES_PER_ROUND).fill(false));
  const [phase, setPhase] = useState<Phase>('idle');
  const [score, setScore] = useState(0);
  const greetedRef = useRef(false);
  const phaseRef = useRef<Phase>('idle');
  phaseRef.current = phase;
  const currentIdxRef = useRef(0);
  currentIdxRef.current = currentIdx;
  const holdStartRef = useRef<number | null>(null);
  const notesRef = useRef<number[]>(notes);
  notesRef.current = notes;

  // Транспонируем под vocalRange — но только октавно, потому что названия нот
  // не должны меняться (читаем «До-Ми-Соль», поём в комфортной октаве).
  const octaveShift = useMemo(() => {
    if (!profile.vocalRange) return 0;
    const center = (profile.vocalRange.lowMidi + profile.vocalRange.highMidi) / 2;
    // Базовая нота C4 = 60. Сдвигаем октавами к ближайшему «центру голоса».
    return Math.round((center - 63) / 12) * 12;
  }, [profile.vocalRange]);

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          'Сейчас я покажу зверюшек на нотных линиях. Послушай и спой их по очереди!',
          { rate: 0.95 },
        ),
      500,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePitch = useCallback((p: PitchData | null) => {
    if (phaseRef.current !== 'sing') return;
    const target = notesRef.current[currentIdxRef.current];
    if (target === undefined) return;
    const targetWithShift = target + octaveShift;
    const onTarget = p !== null && Math.abs(pitchDelta(p.midi, targetWithShift)) <= HIT_TOL;
    if (onTarget) {
      if (holdStartRef.current === null) holdStartRef.current = Date.now();
      const held = Date.now() - holdStartRef.current;
      if (held >= HOLD_MS) {
        // Засчитываем ноту, идём дальше.
        holdStartRef.current = null;
        const idx = currentIdxRef.current;
        setDone(prev => {
          const next = [...prev];
          next[idx] = true;
          return next;
        });
        const nextIdx = idx + 1;
        if (nextIdx >= notesRef.current.length) {
          finishRound(true);
        } else {
          setCurrentIdx(nextIdx);
        }
      }
    } else {
      holdStartRef.current = null;
    }
  }, [octaveShift]);

  const { isListening, pitch, start, stop } = useAudioPitch(handlePitch);

  const playSequence = useCallback(async () => {
    voice.stop();
    setPhase('listen');
    setCurrentIdx(0);
    setDone(new Array(notes.length).fill(false));
    for (let i = 0; i < notes.length; i++) {
      setCurrentIdx(i);
      player.play(notes[i] + octaveShift, 0.9);
      await new Promise(r => setTimeout(r, 950));
    }
    setCurrentIdx(0);
    setPhase('idle');
  }, [notes, octaveShift, player, voice]);

  const beginSing = useCallback(async () => {
    voice.stop();
    setPhase('sing');
    phaseRef.current = 'sing';
    setCurrentIdx(0);
    setDone(new Array(notes.length).fill(false));
    holdStartRef.current = null;
    if (!isListening) await start();
  }, [isListening, notes.length, start, voice]);

  const finishRound = useCallback(
    (success: boolean) => {
      stop();
      if (success) {
        setScore(s => s + 1);
        voice.speak('Молодец! Все ноты на месте!', { rate: 0.95, pitch: 1.25 });
      } else {
        voice.speak('Получилось, но не все. Попробуй ещё раз!', { rate: 0.95 });
      }
      setPhase('roundDone');
      phaseRef.current = 'roundDone';
    },
    [stop, voice],
  );

  const nextRound = () => {
    if (round + 1 >= ROUNDS_TOTAL) {
      finishSession();
      return;
    }
    setRound(round + 1);
    setNotes(pickRandomNotes(NOTES_PER_ROUND));
    setCurrentIdx(0);
    setDone(new Array(NOTES_PER_ROUND).fill(false));
    setPhase('idle');
    phaseRef.current = 'idle';
  };

  const retryRound = () => {
    setCurrentIdx(0);
    setDone(new Array(notes.length).fill(false));
    setPhase('idle');
    phaseRef.current = 'idle';
  };

  const finishSession = () => {
    voice.stop();
    stop();
    const totalStars = Math.min(3, Math.round((score / ROUNDS_TOTAL) * 3));
    const newStickers: string[] = [];
    if (score >= 2 && !profile.stickers.includes('sight-singing-first')) {
      newStickers.push('sight-singing-first');
    }
    update({
      totalStars: profile.totalStars + totalStars,
      stickers: newStickers.length
        ? [...new Set([...profile.stickers, ...newStickers])]
        : profile.stickers,
    });
    router.replace('/(tabs)' as any);
  };

  const cur = notes[currentIdx];
  const curChar = cur !== undefined ? getCharacter(cur) : undefined;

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
        <Text style={styles.headerTitle}>
          Ноты · {round + 1}/{ROUNDS_TOTAL}
        </Text>
        <View style={styles.scorePill}>
          <Text style={styles.scoreText}>⭐ {score}</Text>
        </View>
      </View>

      <View style={styles.mascotRow}>
        <Mascot
          isSpeaking={voice.isSpeaking}
          emotion={phase === 'sing' ? 'singing' : 'happy'}
          size={56}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>Зверюшки на стане</Text>
          <Text style={styles.heroSub}>
            {phase === 'listen'
              ? 'Слушай — я играю по очереди'
              : phase === 'sing'
                ? curChar
                  ? `Сейчас: ${curChar.emoji} ${curChar.ruName}`
                  : 'Пой по порядку'
                : phase === 'roundDone'
                  ? 'Раунд готов!'
                  : 'Сначала послушай, потом спой'}
          </Text>
        </View>
      </View>

      <NotationStaff notes={notes} currentIdx={currentIdx} done={done} />

      <NoteLegend notes={notes} />

      {phase === 'sing' && (
        <View style={styles.singHint}>
          <Text style={styles.singHintText}>
            🎤 Тяни «{curChar?.ruName ?? '?'}»{' '}
            {pitch && `(сейчас: ${pitch.note}${pitch.octave})`}
          </Text>
        </View>
      )}

      {(phase === 'idle' || phase === 'listen') && (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.btn, styles.btnSecondary]}
            onPress={playSequence}
            disabled={phase === 'listen'}
          >
            <Text style={styles.btnText}>
              {phase === 'listen' ? '🔊 Играю...' : '🔊 Послушать'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btn} onPress={beginSing}>
            <Text style={styles.btnText}>🎙 Спой</Text>
          </TouchableOpacity>
        </View>
      )}

      {phase === 'sing' && (
        <TouchableOpacity
          style={[styles.btn, styles.btnSecondary, { alignSelf: 'center' }]}
          onPress={() => finishRound(done.every(Boolean))}
        >
          <Text style={styles.btnText}>Сдаюсь</Text>
        </TouchableOpacity>
      )}

      {phase === 'roundDone' && (
        <View style={styles.roundCard}>
          <Text style={styles.roundTitle}>
            {done.every(Boolean) ? '✓ Все ноты!' : '🙂 Не все попал(а)'}
          </Text>
          <View style={styles.actionsRow}>
            <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={retryRound}>
              <Text style={styles.btnText}>↻ Тот же раунд</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btn} onPress={nextRound}>
              <Text style={styles.btnText}>
                {round + 1 >= ROUNDS_TOTAL ? 'Финал →' : 'Следующий →'}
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backBtn: { padding: 8, width: 40 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: {
    flex: 1, color: '#FFF', fontSize: 18, fontWeight: '700', textAlign: 'center',
  },
  scorePill: {
    backgroundColor: '#3A2F0A',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#FFD70055',
  },
  scoreText: { color: '#FFD700', fontSize: 14, fontWeight: '800' },
  mascotRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#16213E', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#2A2A4A',
  },
  heroTitle: { color: '#FFD700', fontSize: 16, fontWeight: '800' },
  heroSub: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 2 },
  singHint: {
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E9456066',
  },
  singHintText: { color: '#E94560', fontSize: 14, fontWeight: '700' },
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
  roundCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 16,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  roundTitle: { color: '#FFD700', fontSize: 20, fontWeight: '800' },
});
