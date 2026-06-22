import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';

// Фаза 8.2 README — короткий чек осанки перед пением. Не больно, не назидательно:
// маскот показывает позу, ребёнок повторяет, нажимает «Готов!». После 10 показов
// появляется кнопка «Я помню!» — но сам экран всё ещё можно вызвать руками.

interface CheckStep {
  emoji: string;
  text: string;
  hint: string;
}

const STEPS: CheckStep[] = [
  { emoji: '🧍', text: 'Перед пением проверим позу. Встань ровно.', hint: 'Ноги на ширине плеч' },
  { emoji: '💪', text: 'Плечи назад.', hint: 'Расправь плечики' },
  { emoji: '😊', text: 'Подбородок прямо.', hint: 'Не задирай голову' },
  { emoji: '🌬', text: 'Глубокий вдох.', hint: 'Вдохни животиком' },
];

export default function PostureCheckScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [step, setStep] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  // Поднимаем счётчик показов один раз при монтировании. Если ребёнок выйдет
  // назад — мы всё равно считаем это «попыткой» (важно, что он видел экран).
  useEffect(() => {
    update({
      voiceHealth: {
        ...profile.voiceHealth,
        postureShownCount: profile.voiceHealth.postureShownCount + 1,
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Текст шага озвучиваем синхронно при смене step.
  // ВАЖНО: deps только [step] — voice/fade нестабильные (объект voice
  // пересоздаётся каждый рендер), их в deps класть нельзя, иначе эффект
  // перезапускается на каждый рендер → setTimeout(speak) дублируется → речь
  // прерывается на полуслове и начинается заново («вс вст вста встань»).
  // setTimeout убран — на iPhone Safari он разрывает user-gesture контекст,
  // и iOS обрывает речь.
  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: 400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    voice.speak(STEPS[step].text, { rate: 0.95 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // К целевому URL добавляем ?fromPosture=1, чтобы lesson НЕ редиректил
  // обратно на posture-check (счётчик postureShownCount < 10 иначе создавал
  // бесконечный цикл lesson → posture → lesson).
  const buildTarget = () => {
    if (!next || typeof next !== 'string' || !next.startsWith('/')) return '/(tabs)';
    const sep = next.includes('?') ? '&' : '?';
    return `${next}${sep}fromPosture=1`;
  };

  const goNext = () => {
    if (step + 1 >= STEPS.length) {
      voice.stop();
      router.replace(buildTarget() as any);
      return;
    }
    setStep(step + 1);
  };

  const skipAll = () => {
    voice.stop();
    router.replace(buildTarget() as any);
  };

  const current = STEPS[step];
  const isLast = step + 1 >= STEPS.length;
  const canSkip = profile.voiceHealth.postureShownCount >= 10;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={skipAll} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Готовимся петь</Text>
        {canSkip ? (
          <TouchableOpacity onPress={skipAll} style={styles.skipBtn}>
            <Text style={styles.skipText}>Я помню!</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.skipBtn} />
        )}
      </View>

      <View style={styles.progressRow}>
        {STEPS.map((_, i) => (
          <View
            key={i}
            style={[styles.dot, i <= step && styles.dotActive]}
          />
        ))}
      </View>

      <Animated.View style={[styles.stepCard, { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}>
        <Mascot size={120} emotion="happy" />
        <Text style={styles.stepEmoji}>{current.emoji}</Text>
        <Text style={styles.stepTitle}>{current.text}</Text>
        <Text style={styles.stepHint}>{current.hint}</Text>
      </Animated.View>

      <TouchableOpacity style={styles.nextBtn} onPress={goNext}>
        <Text style={styles.nextBtnText}>{isLast ? 'Готов! 🎵' : 'Сделал(а)!'}</Text>
      </TouchableOpacity>

      <Text style={styles.counterText}>
        Шаг {step + 1} из {STEPS.length}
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
    minWidth: 60,
    alignItems: 'flex-end',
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
  stepCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingHorizontal: 20,
  },
  stepEmoji: { fontSize: 60 },
  stepTitle: {
    color: '#FFF',
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
  },
  stepHint: {
    color: '#AAA',
    fontSize: 15,
    textAlign: 'center',
    marginTop: -4,
  },
  nextBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingVertical: 16,
    alignItems: 'center',
    marginHorizontal: 24,
  },
  nextBtnText: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  counterText: {
    color: '#666',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 12,
  },
});
