import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Mascot } from './Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { getStoryIntro, type IntroFrame } from '@/constants/storyIntros';

interface StoryIntroProps {
  // ID интро из STORY_INTROS. Привязан к экрану (например 'lesson', 'catch-game').
  introId: string;
  // Вызывается когда интро завершено (включая случай «нечего показывать»).
  onDone: () => void;
}

// Фаза 3.1 README — мини-история перед уроком. Полноэкранный оверлей с тремя
// кадрами по 3 секунды. Показывается ОДИН раз для каждого introId — потом
// добавляется в profile.seenIntros и просто скипается.
//
// Принцип «эффективность через консерватизм»: если интро отключено в
// настройках или уже виделось — onDone() вызывается синхронно во время
// первого эффекта, до отрисовки модала. Это позволяет ставить компонент
// безусловно в любом экране-уроке.

export function StoryIntro({ introId, onDone }: StoryIntroProps) {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const intro = getStoryIntro(introId);

  // Решаем, нужно ли вообще показывать.
  const shouldShow =
    !!intro && profile.introsEnabled && !profile.seenIntros.includes(introId);

  // Если показывать не нужно — отчитываемся onDone один раз и не рендерим
  // модал. Делаем это в effect, а не сразу в рендере, чтобы не нарушать
  // правила React (нельзя setState родителя во время рендера).
  const reportedRef = useRef(false);
  useEffect(() => {
    if (shouldShow) return;
    if (reportedRef.current) return;
    reportedRef.current = true;
    onDone();
  }, [shouldShow, onDone]);

  if (!shouldShow || !intro) return null;

  return (
    <Modal visible animationType="fade" transparent={false}>
      <Player
        frames={intro.frames}
        ctaText={intro.ctaText}
        onFinish={() => {
          // Помечаем как просмотренное — больше не покажем.
          if (!profile.seenIntros.includes(introId)) {
            update({ seenIntros: [...profile.seenIntros, introId] });
          }
          voice.stop();
          onDone();
        }}
        voice={voice}
      />
    </Modal>
  );
}

interface PlayerProps {
  frames: IntroFrame[];
  ctaText: string;
  onFinish: () => void;
  voice: ReturnType<typeof useMascotVoice>;
}

function Player({ frames, ctaText, onFinish, voice }: PlayerProps) {
  const { profile } = useUserProfile();
  const [index, setIndex] = useState(0);
  const opacity = useRef(new Animated.Value(0)).current;
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const isLast = index === frames.length - 1;
  const frame = frames[index];

  // Озвучиваем текст текущего кадра + анимируем fade-in. На последнем кадре
  // НЕ переходим автоматически — ждём нажатия кнопки.
  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
    opacity.setValue(0);
    Animated.timing(opacity, {
      toValue: 1,
      duration: 350,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    if (isLast) {
      voice.speak(frame.text, { rate: 0.95, pitch: 1.15 });
      return;
    }

    // Переход на следующий кадр только когда И озвучка закончилась,
    // И минимальная длительность кадра прошла (для визуального ритма).
    // Раньше брался жёсткий setTimeout(durationMs) — он прерывал речь
    // через cancel() при старте следующего кадра, и маскот «не успевал
    // договорить». Теперь fallback по длине текста страхует, если onEnd
    // не сработал (некоторые движки молчат).
    let speakDone = false;
    let minTimeDone = false;
    const tryAdvance = () => {
      if (!speakDone || !minTimeDone) return;
      Animated.timing(opacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start(() => setIndex(i => i + 1));
    };

    voice.speak(frame.text, {
      rate: 0.95,
      pitch: 1.15,
      onEnd: () => {
        speakDone = true;
        tryAdvance();
      },
    });

    // Минимальная длительность — берём заданный durationMs.
    const minT = setTimeout(() => {
      minTimeDone = true;
      tryAdvance();
    }, frame.durationMs);
    timersRef.current.push(minT);

    // Жёсткий потолок — на случай, если onEnd не пришёл совсем. Сделан
    // намеренно консервативным (~200мс на символ + 5с буфера), чтобы
    // маскот точно успел дочитать длинные фразы даже на медленном TTS.
    // Ребёнок может пропустить вручную кнопкой «Дальше →» или «Пропустить ›».
    const hardCap = setTimeout(() => {
      speakDone = true;
      tryAdvance();
    }, Math.max(frame.durationMs, frame.text.length * 200 + 5000));
    timersRef.current.push(hardCap);

    return () => {
      timersRef.current.forEach(t => clearTimeout(t));
      timersRef.current = [];
    };
  }, [index]);

  const skipAll = () => {
    timersRef.current.forEach(t => clearTimeout(t));
    voice.stop();
    onFinish();
  };

  return (
    <View style={[styles.root, { backgroundColor: frame.bg }]}>
      {/* Декоративный «фоновый» слой с эмодзи в полупрозрачной зоне.
          Случайные позиции стабильны на одно монтирование кадра. */}
      <DecorationLayer key={index} decorations={frame.decorations} bgSoft={frame.bgSoft} />

      <TouchableOpacity style={styles.skipBtn} onPress={skipAll} activeOpacity={0.85}>
        <Text style={styles.skipBtnText}>Пропустить ›</Text>
      </TouchableOpacity>

      <View style={styles.center}>
        <Animated.View style={{ opacity, alignItems: 'center' }}>
          <Mascot size={140} emotion={frame.mascotEmotion} isSpeaking={voice.isSpeaking} />
          <View style={styles.textBubble}>
            <Text style={styles.text}>{frame.text}</Text>
          </View>
        </Animated.View>
      </View>

      <View style={styles.bottom}>
        <View style={styles.dots}>
          {frames.map((_, i) => (
            <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        {isLast ? (
          <TouchableOpacity style={styles.ctaBtn} onPress={skipAll} activeOpacity={0.85}>
            <Text style={styles.ctaBtnText}>{ctaText} →</Text>
          </TouchableOpacity>
        ) : (
          // Ручной переход — на случай если ребёнок не хочет ждать TTS.
          // Стопает текущую речь и сразу переключает на следующий кадр.
          <TouchableOpacity
            style={styles.nextBtn}
            onPress={() => {
              voice.stop();
              timersRef.current.forEach(t => clearTimeout(t));
              timersRef.current = [];
              setIndex(i => i + 1);
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.nextBtnText}>Дальше →</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

interface DecorationLayerProps {
  decorations: string[];
  bgSoft: string;
}

function DecorationLayer({ decorations, bgSoft }: DecorationLayerProps) {
  // Случайные позиции стабильны на одно монтирование (по key=index в Player).
  const items = useMemo(
    () =>
      decorations.flatMap((emoji, idx) => {
        // По 3 копии каждого декора, разнесённых по экрану.
        return [0, 1, 2].map(copy => ({
          key: `${idx}-${copy}`,
          emoji,
          left: Math.random() * 90,
          top: Math.random() * 80,
          size: 24 + Math.random() * 36,
          opacity: 0.25 + Math.random() * 0.35,
        }));
      }),
    [decorations],
  );
  return (
    <View style={[styles.decoLayer, { backgroundColor: bgSoft + '55' }]} pointerEvents="none">
      {items.map(it => (
        <Text
          key={it.key}
          style={{
            position: 'absolute',
            left: `${it.left}%`,
            top: `${it.top}%`,
            fontSize: it.size,
            opacity: it.opacity,
          }}
        >
          {it.emoji}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  decoLayer: { ...StyleSheet.absoluteFillObject },
  skipBtn: {
    position: 'absolute',
    top: 50,
    right: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: '#00000088',
    borderRadius: 14,
    zIndex: 10,
  },
  skipBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  textBubble: {
    backgroundColor: '#00000088',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 18,
    marginTop: 18,
    maxWidth: 360,
  },
  text: { color: '#FFF', fontSize: 18, lineHeight: 26, textAlign: 'center', fontWeight: '600' },
  bottom: { paddingHorizontal: 24, paddingBottom: 36, gap: 14, alignItems: 'center' },
  dots: { flexDirection: 'row', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFFFFF44' },
  dotActive: { backgroundColor: '#FFF' },
  ctaBtn: {
    backgroundColor: '#FFF',
    paddingVertical: 16,
    paddingHorizontal: 36,
    borderRadius: 16,
  },
  ctaBtnText: { color: '#1E1E2E', fontSize: 18, fontWeight: '800' },
  nextBtn: {
    backgroundColor: '#FFFFFF44',
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FFFFFF88',
  },
  nextBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});
