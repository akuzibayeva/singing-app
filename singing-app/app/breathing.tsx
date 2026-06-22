import { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useMicLevel } from '@/hooks/useMicLevel';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { Mascot } from '@/components/Mascot';
import { PointingHand } from '@/components/PointingHand';
import { StoryIntro } from '@/components/StoryIntro';

type Exercise = 'balloon' | 'candles';
type Phase = 'idle' | 'running' | 'finished';

const BLOW_THRESHOLD = 0.12;

export default function BreathingScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const sfx = useSoundEffects();
  const mic = useMicLevel();

  const [exercise, setExercise] = useState<Exercise>('balloon');
  const [phase, setPhase] = useState<Phase>('idle');
  const [size, setSize] = useState(0.3);
  const [bestExhaleMs, setBestExhaleMs] = useState(0);
  const [candlesLeft, setCandlesLeft] = useState(3);

  const sizeAnim = useRef(new Animated.Value(0.3)).current;
  const exhaleStartRef = useRef<number | null>(null);
  const blowingRef = useRef(false);

  // Мини-история перед упражнением (Фаза 3.1).
  const [introDone, setIntroDone] = useState(false);

  // Вступительная фраза маскота при заходе на экран. Для маленьких,
  // которые не читают, это единственный способ понять, что делать.
  // Без setTimeout — на iPhone Safari задержка теряет user-gesture context,
  // и iOS Safari обрывает речь.
  const greetedRef = useRef(false);
  useEffect(() => {
    if (!introDone) return;
    if (greetedRef.current) return;
    greetedRef.current = true;
    voice.speak(
      exercise === 'balloon'
        ? 'Это упражнение для дыхания. Надуй шарик длинным выдохом!'
        : 'Задуй свечи на торте резкими сильными выдохами!',
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introDone]);

  useEffect(() => {
    mic.setOnLevel(v => {
      if (phase !== 'running') return;

      if (exercise === 'balloon') {
        if (v > 0.05) {
          if (exhaleStartRef.current === null) exhaleStartRef.current = Date.now();
          setSize(prev => {
            const next = Math.min(1, prev + v * 0.04);
            Animated.timing(sizeAnim, {
              toValue: next,
              duration: 80,
              useNativeDriver: true,
            }).start();
            if (next >= 1 && prev < 1) {
              const ms = Date.now() - (exhaleStartRef.current ?? Date.now());
              setBestExhaleMs(b => Math.max(b, ms));
              setPhase('finished');
              sfx.cheer();
              voice.speak('Вот это лёгкие! Молодец!', { rate: 0.95, pitch: 1.3 });
            }
            return next;
          });
        }
      } else if (exercise === 'candles') {
        if (v > BLOW_THRESHOLD && !blowingRef.current) {
          blowingRef.current = true;
          setCandlesLeft(c => {
            const next = Math.max(0, c - 1);
            sfx.pop();
            if (next === 0) {
              setPhase('finished');
              sfx.cheer();
              voice.speak('Все свечи задуты! С днём рождения!', { rate: 1, pitch: 1.35 });
            }
            return next;
          });
          setTimeout(() => {
            blowingRef.current = false;
          }, 600);
        }
      }
    });
  }, [phase, exercise, sfx, voice]);

  const startExercise = async () => {
    if (!mic.isListening) await mic.start();
    setSize(0.3);
    setBestExhaleMs(0);
    setCandlesLeft(3);
    sizeAnim.setValue(0.3);
    exhaleStartRef.current = null;
    blowingRef.current = false;
    setPhase('running');
    if (exercise === 'balloon') {
      voice.speak('Сделай большой вдох и долгий выдох! Надуй шарик!');
    } else {
      voice.speak('Задуй свечи! Дунь резко!');
    }
  };

  const reset = () => {
    setPhase('idle');
    setSize(0.3);
    sizeAnim.setValue(0.3);
    setCandlesLeft(3);
  };

  const exitScreen = () => {
    voice.stop();
    mic.stop();
    if (bestExhaleMs > 0 && !profile.stickers.includes('breathing')) {
      update({ stickers: [...profile.stickers, 'breathing'] });
    }
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <StoryIntro introId="breathing" onDone={() => setIntroDone(true)} />
      <View style={styles.header}>
        <TouchableOpacity onPress={exitScreen} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Дыхание</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, exercise === 'balloon' && styles.tabActive]}
          onPress={() => {
            setExercise('balloon');
            reset();
          }}
        >
          <Text style={[styles.tabText, exercise === 'balloon' && styles.tabTextActive]}>
            🎈 Шарик
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, exercise === 'candles' && styles.tabActive]}
          onPress={() => {
            setExercise('candles');
            reset();
          }}
        >
          <Text style={[styles.tabText, exercise === 'candles' && styles.tabTextActive]}>
            🕯 Свечи
          </Text>
        </TouchableOpacity>
      </View>

      <Mascot isSpeaking={voice.isSpeaking} size={56} />

      <View style={styles.stage}>
        {exercise === 'balloon' ? (
          <Animated.Text
            style={[
              styles.balloon,
              { transform: [{ scale: sizeAnim }] },
            ]}
          >
            🎈
          </Animated.Text>
        ) : (
          <View style={styles.cake}>
            <Text style={styles.cakeIcon}>🎂</Text>
            <View style={styles.candlesRow}>
              {Array.from({ length: 3 }).map((_, i) => (
                <Text key={i} style={[styles.candle, i >= candlesLeft && styles.candleOff]}>
                  {i >= candlesLeft ? '💨' : '🕯'}
                </Text>
              ))}
            </View>
          </View>
        )}
      </View>

      <View style={styles.levelBarOuter}>
        <View
          style={[
            styles.levelBarInner,
            { width: `${Math.round(mic.level * 100)}%` as any },
          ]}
        />
      </View>
      <Text style={styles.hintText}>
        {phase === 'running'
          ? exercise === 'balloon'
            ? 'Дуй ровно и долго! 🌬'
            : 'Дунь резко!'
          : phase === 'finished'
            ? '🌟 Молодец!'
            : exercise === 'balloon'
              ? 'Надуй шарик длинным выдохом'
              : 'Задуй 3 свечи короткими «фу!»'}
      </Text>

      <View style={styles.controls}>
        {phase === 'idle' && (
          <View style={styles.micWrap}>
            {!mic.isListening && <PointingHand direction="right" size={28} />}
            <TouchableOpacity style={[styles.button, styles.buttonPrimary]} onPress={startExercise}>
              <Text style={styles.buttonText}>▶ Начать</Text>
            </TouchableOpacity>
          </View>
        )}
        {phase === 'running' && (
          <TouchableOpacity style={styles.button} onPress={reset}>
            <Text style={styles.buttonText}>↻ Сброс</Text>
          </TouchableOpacity>
        )}
        {phase === 'finished' && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity style={styles.button} onPress={startExercise}>
              <Text style={styles.buttonText}>↻ Ещё</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.button, styles.buttonPrimary]} onPress={exitScreen}>
              <Text style={styles.buttonText}>Готово 🏠</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {bestExhaleMs > 0 && exercise === 'balloon' && (
        <Text style={styles.statText}>
          Лучший выдох: {(bestExhaleMs / 1000).toFixed(1)} сек
        </Text>
      )}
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
    gap: 14,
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
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#16213E',
    borderRadius: 24,
    padding: 4,
    gap: 4,
  },
  tab: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20 },
  tabActive: { backgroundColor: '#E94560' },
  tabText: { color: '#AAA', fontWeight: '600' },
  tabTextActive: { color: '#FFF' },
  stage: {
    width: 220,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balloon: { fontSize: 140 },
  cake: { alignItems: 'center', gap: 6 },
  cakeIcon: { fontSize: 100 },
  candlesRow: { flexDirection: 'row', gap: 16 },
  candle: { fontSize: 38 },
  candleOff: { opacity: 0.3 },
  levelBarOuter: {
    width: '100%',
    maxWidth: 320,
    height: 10,
    backgroundColor: '#16213E',
    borderRadius: 5,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  levelBarInner: {
    height: '100%',
    backgroundColor: '#3498DB',
  },
  hintText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  controls: { alignItems: 'center', gap: 10 },
  micWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  button: {
    backgroundColor: '#444',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 50,
  },
  buttonPrimary: { backgroundColor: '#E94560' },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  statText: {
    color: '#FFD700',
    fontSize: 16,
    fontWeight: '700',
  },
});
