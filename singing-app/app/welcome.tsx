import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Redirect, router } from 'expo-router';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { Mascot } from '@/components/Mascot';
import { PointingHand } from '@/components/PointingHand';

const LINES = [
  'Привет! Я Лисёнок, твой музыкальный друг.',
  'Я научу тебя петь красиво и точно.',
  'Готов? Тогда нажми на красную кнопку!',
];

export default function WelcomeScreen() {
  const { profile } = useUserProfile();
  const voice = useMascotVoice();
  const [step, setStep] = useState(-1);
  const [showDiag, setShowDiag] = useState(false);

  if (profile.onboarded && profile.mascotType) {
    return <Redirect href={'/(tabs)' as any} />;
  }

  const note1Y = useRef(new Animated.Value(0)).current;
  const note1Op = useRef(new Animated.Value(0)).current;
  const note2Y = useRef(new Animated.Value(0)).current;
  const note2Op = useRef(new Animated.Value(0)).current;
  const note3Y = useRef(new Animated.Value(0)).current;
  const note3Op = useRef(new Animated.Value(0)).current;
  const fadeIn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 900, useNativeDriver: true }).start();
    const floatNote = (y: Animated.Value, op: Animated.Value, delay: number) => {
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.parallel([
            Animated.timing(op, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.timing(y, { toValue: -90, duration: 2000, useNativeDriver: true }),
          ]),
          Animated.timing(op, { toValue: 0, duration: 300, useNativeDriver: true }),
          Animated.timing(y, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      ).start();
    };
    floatNote(note1Y, note1Op, 0);
    floatNote(note2Y, note2Op, 700);
    floatNote(note3Y, note3Op, 1400);
    return () => {
      voice.stop();
    };
  }, []);

  // Главное действие — кнопка с явным onPress. Speak вызывается синхронно
  // внутри клика — это требование браузеров для autoplay TTS.
  const handleSay = () => {
    const next = step >= LINES.length - 1 ? step : step + 1;
    if (next !== step) setStep(next);
    voice.speak(LINES[next < 0 ? 0 : next], { rate: 0.78 });
  };

  // Запасной путь — попробовать заговорить вообще без указания языка,
  // дефолтным голосом системы. Помогает, если на машине нет русского TTS.
  const handleTestRaw = () => {
    voice.speak('Привет! Это проверка звука.', { noLang: true });
  };

  const showButton = step >= LINES.length - 1;
  const currentText =
    step < 0 ? '👋 Нажми на красную кнопку, чтобы я заговорил!' : LINES[step];

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.content, { opacity: fadeIn }]}>
        <View style={styles.mascotArea}>
          <Animated.Text
            style={[styles.floatNote, { opacity: note1Op, transform: [{ translateY: note1Y }, { translateX: -55 }] }]}
          >
            ♪
          </Animated.Text>
          <Animated.Text
            style={[styles.floatNote, { opacity: note2Op, transform: [{ translateY: note2Y }] }]}
          >
            ♫
          </Animated.Text>
          <Animated.Text
            style={[styles.floatNote, { opacity: note3Op, transform: [{ translateY: note3Y }, { translateX: 55 }] }]}
          >
            ♪
          </Animated.Text>
          <Mascot isSpeaking={voice.isSpeaking} size={100} />
        </View>

        <View style={styles.bubble}>
          <Text style={styles.bubbleText}>{currentText}</Text>
        </View>

        {!showButton ? (
          <TouchableOpacity style={styles.sayButton} onPress={handleSay}>
            <Text style={styles.sayButtonText}>
              {step < 0 ? '🔊 Скажи, Лисёнок!' : '🔊 Дальше'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.buttonRow}>
            <PointingHand direction="right" size={36} />
            <TouchableOpacity
              style={styles.button}
              onPress={() => {
                voice.stop();
                router.push('/onboard-name' as any);
              }}
            >
              <Text style={styles.buttonText}>Поехали! 🚀</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Диагностика — раскрывается, чтобы понять, почему голоса нет. */}
        <TouchableOpacity onPress={() => setShowDiag(s => !s)} style={styles.diagToggle}>
          <Text style={styles.diagToggleText}>
            {showDiag ? 'Скрыть диагностику ↑' : 'Голоса нет? Открой диагностику ↓'}
          </Text>
        </TouchableOpacity>

        {showDiag && (
          <View style={styles.diagBox}>
            <Text style={styles.diagLine}>
              speechSynthesis: {voice.supported ? '✅ есть' : '❌ нет'}
            </Text>
            <Text style={styles.diagLine}>
              Голосов в системе: <Text style={styles.diagVal}>{voice.voicesCount}</Text>
            </Text>
            <Text style={styles.diagLine}>
              Русский голос: {voice.hasRussian ? '✅ найден' : '❌ нет в системе'}
            </Text>
            {voice.lastError && (
              <Text style={[styles.diagLine, { color: '#E94560' }]}>
                Ошибка: {voice.lastError}
              </Text>
            )}
            <TouchableOpacity style={styles.diagBtn} onPress={handleTestRaw}>
              <Text style={styles.diagBtnText}>🔊 Тест без русского (любой голос)</Text>
            </TouchableOpacity>
            <Text style={styles.diagHint}>
              Если «нет русского в системе» — поставь русский голос:
              {'\n'}macOS: Настройки → Универсальный доступ → Озвучивание → Системный голос → Управление голосами → Русский.
              {'\n'}Windows: Параметры → Время и язык → Язык и регион → Добавить язык → Русский → Распознавание речи.
            </Text>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1A1A2E',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  content: {
    alignItems: 'center',
    gap: 14,
    width: '100%',
    maxWidth: 380,
  },
  mascotArea: {
    height: 160,
    width: 200,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  floatNote: {
    position: 'absolute',
    bottom: 110,
    fontSize: 28,
    color: '#E94560',
    fontWeight: 'bold',
  },
  bubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 14,
    minHeight: 80,
    width: '100%',
    maxWidth: 340,
    justifyContent: 'center',
  },
  bubbleText: {
    color: '#1A1A2E',
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
    textAlign: 'center',
  },
  sayButton: {
    backgroundColor: '#E94560',
    paddingHorizontal: 36,
    paddingVertical: 16,
    borderRadius: 50,
    shadowColor: '#E94560',
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    marginTop: 4,
  },
  sayButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  button: {
    backgroundColor: '#E94560',
    paddingHorizontal: 48,
    paddingVertical: 16,
    borderRadius: 50,
    shadowColor: '#E94560',
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  diagToggle: {
    marginTop: 16,
  },
  diagToggleText: {
    color: '#777',
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  diagBox: {
    width: '100%',
    backgroundColor: '#16213E',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    padding: 12,
    gap: 6,
  },
  diagLine: {
    color: '#DDD',
    fontSize: 13,
  },
  diagVal: {
    color: '#FFD700',
    fontWeight: '700',
  },
  diagBtn: {
    backgroundColor: '#2A2A4A',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 6,
    alignItems: 'center',
  },
  diagBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
  },
  diagHint: {
    color: '#888',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
});
