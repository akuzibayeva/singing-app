import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { Mascot } from '@/components/Mascot';
import { PitchBall } from '@/components/PitchBall';
import { StoryIntro } from '@/components/StoryIntro';
import { classifyPitch, pitchMatch, type MatchLevel } from '@/utils/pitchMatch';

const NOTE_POOL_BEGINNER = [60, 62, 64, 65, 67];
const NOTE_POOL_PRO = [60, 62, 64, 65, 67, 69, 71, 72];

const RANGE_MIN = 48;
const RANGE_MAX = 84;
const FIELD_HEIGHT = 360;
const STAR_TRAVEL_MS = 6000;
// В catch-game звёзды движутся — даём чуть более широкий hit, чтобы успеть.
const HIT_TOLERANCE = 1.0;

interface Star {
  id: number;
  midi: number;
  spawnedAt: number;
  caught: boolean;
  missed: boolean;
  anim: Animated.Value;
}

export default function CatchGameScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const sfx = useSoundEffects();
  const voicePlayer = useVoicePlayer('choir_aahs');

  const [phase, setPhase] = useState<'idle' | 'playing' | 'gameover'>('idle');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(3);
  const [stars, setStars] = useState<Star[]>([]);
  const [level, setLevel] = useState(1);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const livesRef = useRef(lives);
  livesRef.current = lives;
  const starsRef = useRef<Star[]>([]);
  starsRef.current = stars;
  const lastSpawnRef = useRef(0);
  const idCounterRef = useRef(0);
  const matchHoldRef = useRef<Record<number, number>>({});

  const pool = level >= 3 ? NOTE_POOL_PRO : NOTE_POOL_BEGINNER;
  const spawnInterval = Math.max(1000, 2200 - level * 200);

  const handlePitch = useCallback((p: PitchData | null) => {
    if (phaseRef.current !== 'playing' || !p) return;

    starsRef.current.forEach(star => {
      if (star.caught || star.missed) return;
      const elapsed = Date.now() - star.spawnedAt;
      const t = elapsed / STAR_TRAVEL_MS;
      if (t < 0.35 || t > 0.75) return;

      if (pitchMatch(p.midi, star.midi, HIT_TOLERANCE)) {
        const accumulated = (matchHoldRef.current[star.id] ?? 0) + 50;
        matchHoldRef.current[star.id] = accumulated;
        if (accumulated >= 350) {
          catchStar(star.id);
        }
      } else {
        matchHoldRef.current[star.id] = 0;
      }
    });
  }, []);

  const audio = useAudioPitch(handlePitch);

  // Мини-история перед игрой (Фаза 3.1). Greeting откладывается до окончания
  // интро, чтобы их озвучки не накладывались.
  const [introDone, setIntroDone] = useState(false);

  // Вслух объясняем правила сразу при заходе — ребёнок, который не читает,
  // должен понять что делать без помощи взрослого.
  const greetedRef = useRef(false);
  useEffect(() => {
    if (!introDone) return;
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          'Звёзды летят справа налево. Когда звезда в центре — спой её ноту и поймай!',
        ),
      600,
    );
    return () => clearTimeout(t);
  }, [introDone]);

  const catchStar = (id: number) => {
    setStars(prev =>
      prev.map(s => (s.id === id ? { ...s, caught: true } : s)),
    );
    setScore(s => s + 10 + Math.min(combo * 2, 30));
    setCombo(c => c + 1);
    sfx.ding();
    delete matchHoldRef.current[id];
  };

  const missStar = (id: number) => {
    setStars(prev =>
      prev.map(s => (s.id === id ? { ...s, missed: true } : s)),
    );
    setCombo(0);
    setLives(l => {
      const next = l - 1;
      if (next <= 0) {
        setPhase('gameover');
        voice.speak('Конец игры! Молодец!', { rate: 0.95, pitch: 1.3 });
        sfx.whoosh();
      }
      return next;
    });
    sfx.whoosh();
  };

  useEffect(() => {
    if (phase !== 'playing') return;

    const tick = setInterval(() => {
      const now = Date.now();
      if (now - lastSpawnRef.current > spawnInterval) {
        lastSpawnRef.current = now;
        const midi = pool[Math.floor(Math.random() * pool.length)];
        const id = ++idCounterRef.current;
        const anim = new Animated.Value(0);
        const star: Star = { id, midi, spawnedAt: now, caught: false, missed: false, anim };
        setStars(prev => [...prev, star]);
        Animated.timing(anim, {
          toValue: 1,
          duration: STAR_TRAVEL_MS,
          useNativeDriver: true,
        }).start();
        voicePlayer.play(midi, 0.4);
      }

      starsRef.current.forEach(star => {
        if (star.caught || star.missed) return;
        const elapsed = now - star.spawnedAt;
        if (elapsed > STAR_TRAVEL_MS * 0.85) {
          missStar(star.id);
        }
      });

      setStars(prev =>
        prev.filter(s => Date.now() - s.spawnedAt < STAR_TRAVEL_MS + 800),
      );

      const newLevel = Math.floor(score / 100) + 1;
      if (newLevel !== level) setLevel(newLevel);
    }, 50);

    return () => clearInterval(tick);
  }, [phase, level, score, spawnInterval]);

  const startGame = async () => {
    if (!audio.isListening) {
      await audio.start();
    }
    await voicePlayer.preload();
    setScore(0);
    setCombo(0);
    setLives(3);
    setStars([]);
    setLevel(1);
    setPhase('playing');
    voice.speak('Лови звёзды голосом!', { rate: 1, pitch: 1.3 });
  };

  const exitGame = () => {
    voice.stop();
    audio.stop();
    if (score > 0 && !profile.stickers.includes('catch-game')) {
      const newStickers = [...profile.stickers, 'catch-game'];
      update({ stickers: newStickers });
    }
    router.back();
  };

  const midiToY = (midi: number): number => {
    const ratio = (midi - RANGE_MIN) / (RANGE_MAX - RANGE_MIN);
    return (1 - ratio) * FIELD_HEIGHT;
  };

  if (phase === 'gameover') {
    return (
      <View style={styles.resultContainer}>
        <Mascot isSpeaking={voice.isSpeaking} emotion="cheering" size={80} />
        <Text style={styles.title}>Игра окончена!</Text>
        <Text style={styles.bigScore}>{score}</Text>
        <Text style={styles.subText}>Уровень {level}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity style={styles.button} onPress={startGame}>
            <Text style={styles.buttonText}>↻ Ещё раз</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, styles.buttonPrimary]} onPress={exitGame}>
            <Text style={styles.buttonText}>На главную 🏠</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StoryIntro introId="catch-game" onDone={() => setIntroDone(true)} />
      <View style={styles.header}>
        <TouchableOpacity onPress={exitGame} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Поймай ноту</Text>
        <View style={styles.headerStats}>
          <Text style={styles.lives}>{'❤️'.repeat(Math.max(0, lives))}</Text>
          <Text style={styles.scoreText}>{score}</Text>
        </View>
      </View>

      {phase === 'playing' && (
        <Text style={styles.comboText}>
          {combo > 1 ? `🔥 Комбо ×${combo}` : `Уровень ${level}`}
        </Text>
      )}

      <View style={styles.field}>
        {(() => {
          const activeStar = stars.find(s => !s.caught && !s.missed);
          const matchLevel: MatchLevel = activeStar
            ? classifyPitch(audio.pitch?.midi ?? null, activeStar.midi, HIT_TOLERANCE)
            : 'idle';
          return (
            <PitchBall
              targetMidi={activeStar?.midi ?? 60}
              currentMidi={audio.pitch?.midi ?? null}
              matchLevel={matchLevel}
              isListening={audio.isListening}
              height={FIELD_HEIGHT}
              rangeMin={RANGE_MIN}
              rangeMax={RANGE_MAX}
              targetLabel=""
              targetEmoji=""
              hitTolerance={HIT_TOLERANCE}
            />
          );
        })()}

        {stars.map(star => {
          const x = star.anim.interpolate({
            inputRange: [0, 1],
            outputRange: [340, -50],
          });
          const y = midiToY(star.midi);
          const opacity = star.caught
            ? star.anim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.2] })
            : star.missed
              ? star.anim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0] })
              : 1;
          return (
            <Animated.View
              key={star.id}
              style={[
                styles.star,
                {
                  top: y - 18,
                  transform: [{ translateX: x }, { scale: star.caught ? 1.5 : 1 }],
                  opacity,
                },
              ]}
            >
              <Text style={styles.starText}>
                {star.caught ? '✨' : star.missed ? '💨' : '⭐'}
              </Text>
            </Animated.View>
          );
        })}
      </View>

      {phase === 'idle' && (
        <View style={styles.idleControls}>
          <Mascot isSpeaking={voice.isSpeaking} size={60} />
          <Text style={styles.idleHint}>
            🎙 Звёзды летят справа налево.{'\n'}
            Спой их ноту, когда они в центре!
          </Text>
          <TouchableOpacity style={[styles.button, styles.buttonPrimary]} onPress={startGame}>
            <Text style={styles.buttonText}>▶ Старт</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1A1A2E',
    padding: 16,
    paddingTop: 56,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: { padding: 8 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  headerStats: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lives: { fontSize: 18 },
  scoreText: {
    color: '#FFD700',
    fontSize: 22,
    fontWeight: '800',
    minWidth: 50,
    textAlign: 'right',
  },
  comboText: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  field: {
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
    position: 'relative',
  },
  star: {
    position: 'absolute',
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    left: 0,
  },
  starText: { fontSize: 32 },
  idleControls: {
    position: 'absolute',
    top: 100,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#1A1A2EEE',
    padding: 24,
  },
  idleHint: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
  },
  button: {
    backgroundColor: '#444',
    paddingHorizontal: 32,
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
    gap: 14,
  },
  title: { color: '#FFF', fontSize: 26, fontWeight: 'bold' },
  bigScore: {
    color: '#FFD700',
    fontSize: 64,
    fontWeight: '900',
  },
  subText: { color: '#AAA', fontSize: 16 },
});
