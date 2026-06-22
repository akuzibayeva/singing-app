import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';

// Фаза 8.3 README — разогрев перед пением и заминка после.
// mode=warmup → 4 упражнения, mode=cooldown → 2.

interface Exercise {
  emoji: string;
  title: string;
  desc: string;
  prompt: string;
  seconds: number;
}

const WARMUP: Exercise[] = [
  {
    emoji: '🍬',
    title: 'Пожуём жвачку',
    desc: 'Массаж челюсти — открой и закрой рот',
    prompt: 'Жуём жвачку. Челюсть свободная.',
    seconds: 8,
  },
  {
    emoji: '🐴',
    title: 'Лошадка',
    desc: 'Сомкни губы и сделай: бр-р-р-р',
    prompt: 'Брррр! Как лошадка.',
    seconds: 8,
  },
  {
    emoji: '🚨',
    title: 'Сирена',
    desc: 'Уууу — от низкого тона плавно к высокому и обратно',
    prompt: 'У-у-у — как сирена.',
    seconds: 10,
  },
  {
    emoji: '😺',
    title: 'Кошка зевает',
    desc: 'Открой рот пошире — большой зевок',
    prompt: 'Большая зевота, как кошка.',
    seconds: 6,
  },
];

const COOLDOWN: Exercise[] = [
  {
    emoji: '🤫',
    title: 'Мычим тихо',
    desc: 'Сомкни губы и тихонько: м-м-м-м',
    prompt: 'Тихое мычание, голос отдыхает.',
    seconds: 10,
  },
  {
    emoji: '🥱',
    title: 'Зеваем',
    desc: 'Большой зевок — рот пошире',
    prompt: 'Зевок — большой и медленный.',
    seconds: 6,
  },
];

export default function WarmupScreen() {
  const { profile } = useUserProfile();
  const voice = useMascotVoice();
  const { mode, next } = useLocalSearchParams<{ mode?: string; next?: string }>();
  const isCooldown = mode === 'cooldown';
  const exercises = isCooldown ? COOLDOWN : WARMUP;

  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(exercises[0].seconds);
  const [running, setRunning] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const greetedRef = useRef(false);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  // Озвучка: на первом шаге — объединённая фраза "приветствие + первое упражнение".
  // На последующих — только prompt текущего упражнения.
  // Без setTimeout (iPhone Safari теряет user-gesture context и обрывает речь).
  // ВАЖНО: deps только [index, isCooldown]. Если положить сюда voice/fade/ring
  // (нестабильные объекты), эффект перезапускается на каждый рендер.
  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: 400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    setRemaining(exercises[index].seconds);
    setRunning(false);
    ring.setValue(0);
    let text = exercises[index].prompt;
    if (index === 0 && !greetedRef.current) {
      greetedRef.current = true;
      const intro = isCooldown
        ? 'Молодец! Давай немного успокоим голос.'
        : 'Перед пением — короткий разогрев. Повторяй за мной!';
      text = `${intro} ${exercises[index].prompt}`;
    }
    voice.speak(text, { rate: 0.95 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, isCooldown]);

  // Прогресс-кольцо синхронно с countdown'ом.
  useEffect(() => {
    if (!running) return;
    Animated.timing(ring, {
      toValue: 1,
      duration: remaining * 1000,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();
    const id = setInterval(() => {
      setRemaining(r => {
        if (r <= 1) {
          clearInterval(id);
          setRunning(false);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const startEx = () => {
    setRunning(true);
  };

  const goNext = () => {
    voice.stop();
    if (index + 1 >= exercises.length) {
      const target = (next && typeof next === 'string' && next.startsWith('/')) ? next : '/(tabs)';
      router.replace(target as any);
      return;
    }
    setIndex(index + 1);
  };

  const skipAll = () => {
    voice.stop();
    const target = (next && typeof next === 'string' && next.startsWith('/')) ? next : '/(tabs)';
    router.replace(target as any);
  };

  const current = exercises[index];
  const isLast = index + 1 >= exercises.length;
  const done = remaining === 0 && !running;
  const ringWidth = ring.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={skipAll} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isCooldown ? 'Заминка' : 'Разогрев'}
        </Text>
        <TouchableOpacity onPress={skipAll} style={styles.skipBtn}>
          <Text style={styles.skipText}>Пропустить</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.progressRow}>
        {exercises.map((_, i) => (
          <View key={i} style={[styles.dot, i <= index && styles.dotActive]} />
        ))}
      </View>

      <Animated.View
        style={[
          styles.card,
          { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] },
        ]}
      >
        <Mascot size={108} emotion="singing" />
        <Text style={styles.emoji}>{current.emoji}</Text>
        <Text style={styles.title}>{current.title}</Text>
        <Text style={styles.desc}>{current.desc}</Text>

        <View style={styles.timerWrap}>
          <View style={styles.timerOuter}>
            <Animated.View style={[styles.timerInner, { width: ringWidth }]} />
          </View>
          <Text style={styles.timerText}>
            {running ? `${remaining}с` : done ? '✓' : `${current.seconds}с`}
          </Text>
        </View>
      </Animated.View>

      {!running && !done && (
        <TouchableOpacity style={styles.startBtn} onPress={startEx}>
          <Text style={styles.startBtnText}>▶ Поехали!</Text>
        </TouchableOpacity>
      )}
      {(running || done) && (
        <TouchableOpacity
          style={[styles.startBtn, !done && styles.startBtnDim]}
          onPress={goNext}
          disabled={!done}
        >
          <Text style={styles.startBtnText}>
            {done ? (isLast ? 'Готово! 🎵' : 'Дальше →') : `Делаем... ${remaining}с`}
          </Text>
        </TouchableOpacity>
      )}

      <Text style={styles.counterText}>
        Упражнение {index + 1} из {exercises.length}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1A1A2E',
    padding: 20,
    paddingTop: 56,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: { padding: 8 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: {
    flex: 1,
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  skipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  skipText: { color: '#888', fontSize: 13, fontWeight: '600' },
  progressRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    marginBottom: 8,
    justifyContent: 'center',
  },
  dot: {
    width: 26,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2A2A4A',
  },
  dotActive: { backgroundColor: '#FFD700' },
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 20,
  },
  emoji: { fontSize: 60 },
  title: {
    color: '#FFD700',
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  desc: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
    marginTop: -2,
  },
  timerWrap: {
    width: '100%',
    maxWidth: 280,
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  timerOuter: {
    width: '100%',
    height: 12,
    borderRadius: 6,
    backgroundColor: '#2A2A4A',
    overflow: 'hidden',
  },
  timerInner: {
    height: '100%',
    backgroundColor: '#2ECC71',
    borderRadius: 6,
  },
  timerText: {
    color: '#AAA',
    fontSize: 13,
    fontWeight: '700',
  },
  startBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingVertical: 16,
    alignItems: 'center',
    marginHorizontal: 24,
  },
  startBtnDim: { backgroundColor: '#3A2A3A' },
  startBtnText: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  counterText: {
    color: '#666',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 12,
  },
});
