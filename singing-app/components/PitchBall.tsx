import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import type { MatchLevel } from '@/utils/pitchMatch';

interface PitchBallProps {
  targetMidi: number;
  currentMidi: number | null;
  // Трёхуровневая обратная связь: hit (точно), close (почти), miss (мимо), idle (нет голоса).
  matchLevel?: MatchLevel;
  isListening: boolean;
  height?: number;
  rangeMin?: number;
  rangeMax?: number;
  targetLabel?: string;
  targetEmoji?: string;
  // Полутона. Зона hit (зелёная) — узкая. Зона close (жёлтая) — пошире.
  hitTolerance?: number;
  closeTolerance?: number;
}

// Меньше сглаживания = живее реакция шарика на голос. Раньше было 0.55,
// при тихом микрофоне это давало эффект «залипания».
const SMOOTHING = 0.3;

// Палитра под roadmap: зелёный — попал, жёлтый — близко, красный — мимо.
const COLOR_HIT = '#2ECC71';
const COLOR_CLOSE = '#F1C40F';
const COLOR_MISS = '#E94560';
const COLOR_IDLE = '#E94560';

function colorFor(level: MatchLevel): string {
  switch (level) {
    case 'hit':
      return COLOR_HIT;
    case 'close':
      return COLOR_CLOSE;
    case 'miss':
      return COLOR_MISS;
    default:
      return COLOR_IDLE;
  }
}

export function PitchBall({
  targetMidi,
  currentMidi,
  matchLevel = 'idle',
  isListening,
  height = 320,
  rangeMin = 48,
  rangeMax = 84,
  targetLabel,
  targetEmoji = '🎯',
  hitTolerance = 0.7,
  closeTolerance = 1.6,
}: PitchBallProps) {
  const ballY = useRef(new Animated.Value(height / 2)).current;
  const ballOp = useRef(new Animated.Value(0)).current;
  const ballScale = useRef(new Animated.Value(1)).current;
  // Glow — пульсирующий ореол вокруг шарика на успехе.
  const glowScale = useRef(new Animated.Value(1)).current;
  const glowOp = useRef(new Animated.Value(0)).current;
  const smoothedMidi = useRef<number | null>(null);
  const wasHitRef = useRef(false);

  useEffect(() => {
    if (currentMidi === null) {
      Animated.timing(ballOp, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start();
      smoothedMidi.current = null;
      return;
    }

    if (smoothedMidi.current === null) {
      smoothedMidi.current = currentMidi;
    } else {
      smoothedMidi.current =
        smoothedMidi.current * SMOOTHING + currentMidi * (1 - SMOOTHING);
    }

    const clamped = Math.max(rangeMin, Math.min(rangeMax, smoothedMidi.current));
    const ratio = (clamped - rangeMin) / (rangeMax - rangeMin);
    const y = (1 - ratio) * height;

    Animated.parallel([
      Animated.timing(ballY, {
        toValue: y,
        duration: 80,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(ballOp, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
  }, [currentMidi, height, rangeMin, rangeMax]);

  // Анимация шарика и glow в зависимости от matchLevel.
  useEffect(() => {
    const isHit = matchLevel === 'hit';
    if (isHit) {
      Animated.sequence([
        Animated.timing(ballScale, { toValue: 1.25, duration: 180, useNativeDriver: true }),
        Animated.timing(ballScale, { toValue: 1.1, duration: 180, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.timing(ballScale, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    }

    // Glow пульсирует только в момент перехода в hit — это даёт чёткий
    // визуальный «бамс!» на попадание, не мельтешит при удержании.
    if (isHit && !wasHitRef.current) {
      glowScale.setValue(1);
      glowOp.setValue(0.9);
      Animated.parallel([
        Animated.timing(glowScale, {
          toValue: 2.2,
          duration: 600,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(glowOp, {
          toValue: 0,
          duration: 600,
          useNativeDriver: true,
        }),
      ]).start();
    }
    wasHitRef.current = isHit;
  }, [matchLevel]);

  const targetRatio = (targetMidi - rangeMin) / (rangeMax - rangeMin);
  const targetY = (1 - targetRatio) * height;

  // Внутренняя hit-зона (зелёная) и внешняя close-зона (жёлтая) — рисуем
  // обе, чтобы ребёнок видел и «куда попасть точно», и «куда приблизиться».
  const zoneTopHit =
    (1 - (Math.min(targetMidi + hitTolerance, rangeMax) - rangeMin) / (rangeMax - rangeMin)) * height;
  const zoneBottomHit =
    (1 - (Math.max(targetMidi - hitTolerance, rangeMin) - rangeMin) / (rangeMax - rangeMin)) * height;
  const zoneTopClose =
    (1 - (Math.min(targetMidi + closeTolerance, rangeMax) - rangeMin) / (rangeMax - rangeMin)) * height;
  const zoneBottomClose =
    (1 - (Math.max(targetMidi - closeTolerance, rangeMin) - rangeMin) / (rangeMax - rangeMin)) * height;

  const ballColor = colorFor(matchLevel);
  const isHit = matchLevel === 'hit';
  const isClose = matchLevel === 'close';

  return (
    <View style={[styles.container, { height }]}>
      <View style={styles.scale}>
        {[rangeMax, rangeMax - 12, rangeMax - 24, rangeMin].map(midi => {
          const ratio = (midi - rangeMin) / (rangeMax - rangeMin);
          const y = (1 - ratio) * height;
          return (
            <View key={midi} style={[styles.scaleTick, { top: y - 1 }]}>
              <Text style={styles.scaleLabel}>{midiOctaveLabel(midi)}</Text>
            </View>
          );
        })}
      </View>

      {/* Жёлтая «почти» зона — снаружи. */}
      <View
        style={[
          styles.zone,
          {
            top: zoneTopClose,
            height: zoneBottomClose - zoneTopClose,
            backgroundColor: isClose ? '#F1C40F22' : '#FFFFFF08',
            borderColor: isClose ? '#F1C40F77' : '#FFFFFF18',
          },
        ]}
      />

      {/* Зелёная hit-зона — внутри жёлтой. */}
      <View
        style={[
          styles.zone,
          {
            top: zoneTopHit,
            height: zoneBottomHit - zoneTopHit,
            backgroundColor: isHit ? '#2ECC7130' : '#FFFFFF0F',
            borderColor: isHit ? '#2ECC7188' : '#FFFFFF22',
          },
        ]}
      />

      <View
        style={[
          styles.targetLine,
          { top: targetY - 2, backgroundColor: isHit ? COLOR_HIT : '#FFD700' },
        ]}
      />

      <View style={[styles.targetTag, { top: targetY - 18 }]}>
        <Text style={styles.targetTagText}>
          {targetEmoji} {targetLabel ?? ''}
        </Text>
      </View>

      {/* Glow за шариком — вспышка на момент попадания. */}
      <Animated.View
        style={[
          styles.glow,
          {
            transform: [{ translateY: ballY }, { scale: glowScale }],
            opacity: glowOp,
            backgroundColor: COLOR_HIT,
            shadowColor: COLOR_HIT,
          },
        ]}
        pointerEvents="none"
      />

      <Animated.View
        style={[
          styles.ball,
          {
            transform: [{ translateY: ballY }, { scale: ballScale }],
            opacity: ballOp,
            backgroundColor: ballColor,
            shadowColor: ballColor,
          },
        ]}
      >
        <Text style={styles.ballEmoji}>{isHit ? '✨' : isClose ? '🎵' : '🎵'}</Text>
      </Animated.View>

      {!isListening && (
        <View style={styles.idleOverlay}>
          <Text style={styles.idleText}>🎙 Включи микрофон, чтобы шарик двигался</Text>
        </View>
      )}
    </View>
  );
}

const NOTE_NAMES = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];

function midiOctaveLabel(midi: number): string {
  const idx = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[idx]}${oct}`;
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#0F1A2E',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    overflow: 'hidden',
    position: 'relative',
  },
  scale: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 50,
    paddingLeft: 8,
  },
  scaleTick: {
    position: 'absolute',
    left: 8,
    height: 2,
  },
  scaleLabel: {
    color: '#444',
    fontSize: 10,
    fontWeight: '600',
    transform: [{ translateY: -6 }],
  },
  zone: {
    position: 'absolute',
    left: 56,
    right: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  targetLine: {
    position: 'absolute',
    left: 56,
    right: 12,
    height: 4,
    borderRadius: 2,
  },
  targetTag: {
    position: 'absolute',
    right: 14,
    backgroundColor: '#FFD70022',
    borderColor: '#FFD70066',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  targetTagText: {
    color: '#FFD700',
    fontSize: 13,
    fontWeight: '700',
  },
  glow: {
    position: 'absolute',
    left: '50%',
    width: 56,
    height: 56,
    borderRadius: 28,
    marginLeft: -28,
    marginTop: -28,
    shadowOpacity: 0.9,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
  },
  ball: {
    position: 'absolute',
    left: '50%',
    width: 56,
    height: 56,
    borderRadius: 28,
    marginLeft: -28,
    marginTop: -28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.6,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  ballEmoji: {
    fontSize: 24,
  },
  idleOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F1A2EBB',
  },
  idleText: {
    color: '#AAA',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 16,
  },
});
