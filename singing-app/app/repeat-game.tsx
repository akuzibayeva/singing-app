import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { Mascot } from '@/components/Mascot';
import { PointingHand } from '@/components/PointingHand';
import { StoryIntro } from '@/components/StoryIntro';

type GamePhase = 'idle' | 'playing' | 'listening' | 'roundDone' | 'finished';

const NOTE_LABELS: Record<number, string> = {
  60: 'До', 62: 'Ре', 64: 'Ми', 65: 'Фа', 67: 'Соль', 69: 'Ля', 71: 'Си', 72: 'До',
};

const COLORS = ['#2ECC71', '#3498DB', '#9B59B6', '#E74C3C', '#F39C12'];

const ROUNDS: number[][] = [
  [60, 64, 67],
  [60, 62, 64, 65],
  [67, 64, 60, 64, 67],
];

function pitchMatch(detectedMidi: number, targetMidi: number): boolean {
  const diff = ((detectedMidi - targetMidi) % 12 + 18) % 12 - 6;
  return Math.abs(diff) <= 2;
}

export default function RepeatGameScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const sfx = useSoundEffects();
  const voicePlayer = useVoicePlayer('choir_aahs');

  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<GamePhase>('idle');
  const [userIndex, setUserIndex] = useState(0);
  const [hits, setHits] = useState<boolean[]>([]);
  const [activeNoteIdx, setActiveNoteIdx] = useState<number | null>(null);
  const [totalScore, setTotalScore] = useState(0);

  const sequence = ROUNDS[round] ?? ROUNDS[0];
  const userIndexRef = useRef(0);
  const phaseRef = useRef<GamePhase>('idle');
  const matchStartRef = useRef<number | null>(null);

  userIndexRef.current = userIndex;
  phaseRef.current = phase;

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  // Мини-история перед игрой (Фаза 3.1). Greeting откладывается до окончания
  // интро, чтобы их озвучки не накладывались.
  const [introDone, setIntroDone] = useState(false);

  // Объясняем правила вслух при заходе на экран.
  const greetedRef = useRef(false);
  useEffect(() => {
    if (!introDone) return;
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          'Послушай мелодию, а потом повтори её голосом. Чем больше повторишь подряд, тем лучше!',
        ),
      600,
    );
    return () => clearTimeout(t);
  }, [introDone]);

  const playSequence = useCallback(async () => {
    setPhase('playing');
    setActiveNoteIdx(null);
    voice.speak('Слушай и запоминай!', { rate: 1, pitch: 1.3 });

    await new Promise(r => setTimeout(r, 1300));

    await voicePlayer.preload();
    for (let i = 0; i < sequence.length; i++) {
      setActiveNoteIdx(i);
      voicePlayer.play(sequence[i], 0.65);
      await new Promise(r => setTimeout(r, 750));
    }

    setActiveNoteIdx(null);
    setUserIndex(0);
    setHits(new Array(sequence.length).fill(false));
    voice.speak('Теперь твоя очередь! Пой по порядку.', { rate: 0.95, pitch: 1.25 });
    setTimeout(() => setPhase('listening'), 1500);
  }, [sequence, voice, voicePlayer]);

  const handlePitch = useCallback(
    (p: PitchData | null) => {
      if (phaseRef.current !== 'listening') return;
      if (!p || p.clarity < 0.85) {
        matchStartRef.current = null;
        return;
      }
      const target = sequence[userIndexRef.current];
      if (target === undefined) return;
      if (pitchMatch(p.midi, target)) {
        if (matchStartRef.current === null) matchStartRef.current = Date.now();
        const heldFor = Date.now() - matchStartRef.current;
        if (heldFor > 700) {
          matchStartRef.current = null;
          sfx.ding();
          const idx = userIndexRef.current;
          setHits(prev => {
            const next = [...prev];
            next[idx] = true;
            return next;
          });
          const nextIdx = idx + 1;
          if (nextIdx >= sequence.length) {
            setPhase('roundDone');
            setTotalScore(s => s + sequence.length);
            sfx.cheer();
            voice.speak('Отлично! Ты повторил всё!', { rate: 0.95, pitch: 1.3 });
          } else {
            setUserIndex(nextIdx);
          }
        }
      } else {
        matchStartRef.current = null;
      }
    },
    [sequence, sfx, voice],
  );

  const { isListening, pitch, start, stop } = useAudioPitch(handlePitch);

  const startGame = useCallback(() => {
    if (!isListening) {
      voice.speak('Сначала включи микрофон!');
      return;
    }
    playSequence();
  }, [isListening, playSequence, voice]);

  const nextRound = useCallback(() => {
    if (round + 1 >= ROUNDS.length) {
      const newStickers = [...profile.stickers];
      let added = false;
      if (!newStickers.includes('repeat-3')) {
        newStickers.push('repeat-3');
        added = true;
      }
      if (totalScore + sequence.length >= 12 && !newStickers.includes('repeat-5')) {
        newStickers.push('repeat-5');
        added = true;
      }
      if (added) update({ stickers: newStickers });
      setPhase('finished');
      sfx.fanfare();
      voice.speak('Ты прошёл все раунды! Ты молодец!', { rate: 0.95, pitch: 1.3 });
    } else {
      setRound(r => r + 1);
      setUserIndex(0);
      setHits([]);
      setPhase('idle');
    }
  }, [round, profile.stickers, totalScore, sequence.length, sfx, voice, update]);

  const exitGame = () => {
    voice.stop();
    stop();
    router.back();
  };

  if (phase === 'finished') {
    return (
      <View style={styles.resultContainer}>
        <Mascot isSpeaking={voice.isSpeaking} emotion="cheering" size={80} />
        <Text style={styles.resultTitle}>Ты прошёл все раунды! 🎉</Text>
        <Text style={styles.resultScore}>{totalScore} нот повторено</Text>
        <TouchableOpacity style={styles.button} onPress={exitGame}>
          <Text style={styles.buttonText}>На главную 🏠</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <StoryIntro introId="repeat-game" onDone={() => setIntroDone(true)} />
      <View style={styles.header}>
        <TouchableOpacity onPress={exitGame} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Повтори за мной</Text>
        <Text style={styles.roundText}>Раунд {round + 1}/{ROUNDS.length}</Text>
      </View>

      <Mascot
        isSpeaking={voice.isSpeaking}
        size={64}
        bubble={
          phase === 'playing'
            ? 'Слушай!'
            : phase === 'listening'
              ? 'Твоя очередь!'
              : phase === 'roundDone'
                ? 'Отлично!'
                : 'Готов?'
        }
      />

      <View style={styles.sequenceRow}>
        {sequence.map((midi, i) => {
          const label = NOTE_LABELS[midi] ?? String(midi);
          const color = COLORS[i % COLORS.length];
          const isActive = activeNoteIdx === i || (phase === 'listening' && userIndex === i);
          const isHit = hits[i];
          return (
            <View
              key={i}
              style={[
                styles.noteBox,
                isActive && [styles.noteBoxActive, { borderColor: color }],
                isHit && [styles.noteBoxHit, { backgroundColor: color }],
              ]}
            >
              <Text style={[styles.noteBoxLabel, (isActive || isHit) && { color: '#FFF' }]}>
                {label}
              </Text>
            </View>
          );
        })}
      </View>

      {phase === 'listening' && (
        <View style={styles.hintBox}>
          <Text style={styles.hintText}>
            Пой ноту:{' '}
            <Text style={{ color: '#FFD700', fontSize: 20 }}>
              {NOTE_LABELS[sequence[userIndex]]}
            </Text>
          </Text>
          {pitch && (
            <Text style={styles.singingText}>
              Ты поёшь: {pitch.note}{pitch.octave}
            </Text>
          )}
        </View>
      )}

      <View style={styles.controls}>
        {!isListening && (
          <View style={styles.micWrap}>
            <PointingHand direction="right" size={28} />
            <TouchableOpacity style={styles.button} onPress={start}>
              <Text style={styles.buttonText}>🎙 Включить микрофон</Text>
            </TouchableOpacity>
          </View>
        )}

        {isListening && phase === 'idle' && (
          <TouchableOpacity style={[styles.button, styles.buttonPrimary]} onPress={startGame}>
            <Text style={styles.buttonText}>▶ Начать раунд</Text>
          </TouchableOpacity>
        )}

        {phase === 'playing' && (
          <Text style={styles.statusText}>🎵 Запоминай мелодию...</Text>
        )}

        {phase === 'roundDone' && (
          <TouchableOpacity style={[styles.button, styles.buttonPrimary]} onPress={nextRound}>
            <Text style={styles.buttonText}>
              {round + 1 >= ROUNDS.length ? 'Финиш 🏆' : 'Следующий раунд →'}
            </Text>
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
    padding: 24,
    paddingTop: 56,
    paddingBottom: 48,
    gap: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 380,
  },
  backBtn: {
    padding: 8,
    marginRight: 8,
  },
  backText: {
    color: '#AAAAAA',
    fontSize: 22,
  },
  headerTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  roundText: {
    color: '#888',
    fontSize: 13,
  },
  sequenceRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginVertical: 8,
  },
  noteBox: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#16213E',
    borderWidth: 2,
    borderColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteBoxActive: {
    borderWidth: 3,
    transform: [{ scale: 1.1 }],
  },
  noteBoxHit: {
    borderColor: '#FFFFFF',
  },
  noteBoxLabel: {
    color: '#AAA',
    fontSize: 18,
    fontWeight: '700',
  },
  hintBox: {
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16213E',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  hintText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  singingText: {
    color: '#888',
    fontSize: 13,
  },
  controls: {
    alignItems: 'center',
    gap: 12,
  },
  micWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusText: {
    color: '#FFD700',
    fontSize: 16,
    fontWeight: '600',
  },
  button: {
    backgroundColor: '#444',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 50,
  },
  buttonPrimary: {
    backgroundColor: '#E94560',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  resultContainer: {
    flex: 1,
    backgroundColor: '#1A1A2E',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 16,
  },
  resultTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  resultScore: {
    color: '#FFD700',
    fontSize: 18,
    fontWeight: '700',
  },
});
