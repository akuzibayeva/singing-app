import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { getMascot, mascotStage, type MascotType } from '@/constants/mascots';
import { useUserProfile, type EquippedItems } from '@/hooks/useUserProfile';
import { getShopItem } from '@/constants/shop';

export type MascotEmotion = 'idle' | 'happy' | 'sad' | 'cheering' | 'singing' | 'sleeping';

interface MascotProps {
  isSpeaking?: boolean;
  emotion?: MascotEmotion;
  bubble?: string | null;
  size?: number;
  bubbleAlign?: 'left' | 'right' | 'top';
  // Явно задать тип маскота. Если не указан — берётся из профиля.
  type?: MascotType | null;
  // Явно задать стадию. Если не указано — считается по streakDays из профиля.
  stage?: 0 | 1 | 2;
  // Переопределить надетое (для превью в магазине). null — снять с маскота;
  // undefined — оставить значение из профиля.
  equippedOverride?: Partial<EquippedItems>;
}

export function Mascot({
  isSpeaking,
  emotion = 'idle',
  bubble,
  size = 80,
  bubbleAlign = 'top',
  type,
  stage,
  equippedOverride,
}: MascotProps) {
  const { profile } = useUserProfile();
  const character = getMascot(type ?? profile.mascotType);
  const resolvedStage = stage ?? mascotStage(profile.streakDays);
  const baseEmoji = character.stages[resolvedStage];

  // Слои магазина: смешиваем профиль с переопределением. Если override указал
  // null — слот снят, undefined — берём из профиля.
  const equipped: EquippedItems = {
    hat: equippedOverride && 'hat' in equippedOverride ? equippedOverride.hat ?? null : profile.equipped.hat,
    accessory: equippedOverride && 'accessory' in equippedOverride ? equippedOverride.accessory ?? null : profile.equipped.accessory,
    badge: equippedOverride && 'badge' in equippedOverride ? equippedOverride.badge ?? null : profile.equipped.badge,
  };
  const wornItems = [
    getShopItem(equipped.hat),
    getShopItem(equipped.accessory),
    getShopItem(equipped.badge),
  ].filter((i): i is NonNullable<typeof i> => !!i);

  const bounce = useRef(new Animated.Value(0)).current;
  const talkScale = useRef(new Animated.Value(1)).current;
  const wobble = useRef(new Animated.Value(0)).current;
  const cheerAnim = useRef(new Animated.Value(0)).current;
  // Для singing — раскачка вправо-влево и плавающий нот-эмодзи над головой.
  const sing = useRef(new Animated.Value(0)).current;
  const singNoteY = useRef(new Animated.Value(0)).current;
  const singNoteOp = useRef(new Animated.Value(0)).current;
  // Для sleeping — лёгкое дыхание (scale ±2%) и всплывающие «z».
  const sleepBreath = useRef(new Animated.Value(0)).current;
  const sleepZY = useRef(new Animated.Value(0)).current;
  const sleepZOp = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Когда маскот «спит», прыжок останавливаем — иначе он подскакивает во сне.
    if (emotion === 'sleeping') {
      bounce.stopAnimation();
      bounce.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, { toValue: -6, duration: 900, useNativeDriver: true }),
        Animated.timing(bounce, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [emotion]);

  useEffect(() => {
    if (isSpeaking) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(talkScale, { toValue: 1.1, duration: 160, useNativeDriver: true }),
          Animated.timing(talkScale, { toValue: 1, duration: 160, useNativeDriver: true }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }
    talkScale.setValue(1);
  }, [isSpeaking]);

  useEffect(() => {
    if (emotion === 'sad') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(wobble, { toValue: -1, duration: 220, useNativeDriver: true }),
          Animated.timing(wobble, { toValue: 1, duration: 220, useNativeDriver: true }),
          Animated.timing(wobble, { toValue: 0, duration: 220, useNativeDriver: true }),
        ]),
      ).start();
    } else if (emotion === 'cheering') {
      Animated.sequence([
        Animated.timing(cheerAnim, { toValue: -30, duration: 250, useNativeDriver: true }),
        Animated.spring(cheerAnim, { toValue: 0, useNativeDriver: true, bounciness: 16 }),
      ]).start();
    } else {
      wobble.setValue(0);
      cheerAnim.setValue(0);
    }
  }, [emotion]);

  // sleeping: медленное «дыхание» (scale-loop) + плывущие вверх z.
  useEffect(() => {
    if (emotion !== 'sleeping') {
      sleepBreath.setValue(0);
      sleepZOp.setValue(0);
      sleepZY.setValue(0);
      return;
    }
    const breath = Animated.loop(
      Animated.sequence([
        Animated.timing(sleepBreath, { toValue: 1, duration: 1800, useNativeDriver: true }),
        Animated.timing(sleepBreath, { toValue: 0, duration: 1800, useNativeDriver: true }),
      ]),
    );
    const zLoop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(sleepZY, { toValue: -60, duration: 1700, useNativeDriver: true }),
          Animated.timing(sleepZOp, { toValue: 1, duration: 400, useNativeDriver: true }),
        ]),
        Animated.timing(sleepZOp, { toValue: 0, duration: 400, useNativeDriver: true }),
        Animated.timing(sleepZY, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    breath.start();
    zLoop.start();
    return () => {
      breath.stop();
      zLoop.stop();
      sleepBreath.setValue(0);
      sleepZOp.setValue(0);
      sleepZY.setValue(0);
    };
  }, [emotion]);

  // singing: непрерывное лёгкое покачивание + всплывающие нотки.
  useEffect(() => {
    if (emotion === 'singing') {
      const swayLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(sing, { toValue: -1, duration: 320, useNativeDriver: true }),
          Animated.timing(sing, { toValue: 1, duration: 320, useNativeDriver: true }),
        ]),
      );
      const noteLoop = Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(singNoteY, { toValue: -50, duration: 1100, useNativeDriver: true }),
            Animated.timing(singNoteOp, { toValue: 1, duration: 300, useNativeDriver: true }),
          ]),
          Animated.timing(singNoteOp, { toValue: 0, duration: 400, useNativeDriver: true }),
          Animated.timing(singNoteY, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      );
      swayLoop.start();
      noteLoop.start();
      return () => {
        swayLoop.stop();
        noteLoop.stop();
        sing.setValue(0);
        singNoteOp.setValue(0);
        singNoteY.setValue(0);
      };
    }
    sing.setValue(0);
    singNoteOp.setValue(0);
  }, [emotion]);

  const rotate = wobble.interpolate({ inputRange: [-1, 1], outputRange: ['-6deg', '6deg'] });
  const singTilt = sing.interpolate({ inputRange: [-1, 1], outputRange: ['-8deg', '8deg'] });
  const sleepScale = sleepBreath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] });

  return (
    <View style={[styles.container, bubbleAlign === 'right' && styles.row]}>
      {bubble && bubbleAlign === 'top' && (
        <View style={styles.bubbleTop}>
          <Text style={styles.bubbleText}>{bubble}</Text>
        </View>
      )}
      <View style={{ position: 'relative' }}>
        {emotion === 'singing' && (
          <Animated.Text
            style={[
              styles.singNote,
              {
                fontSize: size * 0.35,
                opacity: singNoteOp,
                transform: [{ translateY: singNoteY }],
              },
            ]}
            pointerEvents="none"
          >
            {character.noteEmoji}
          </Animated.Text>
        )}
        {emotion === 'sleeping' && (
          <Animated.Text
            style={[
              styles.singNote,
              {
                fontSize: size * 0.4,
                opacity: sleepZOp,
                transform: [{ translateY: sleepZY }],
              },
            ]}
            pointerEvents="none"
          >
            💤
          </Animated.Text>
        )}
        {emotion === 'sleeping' ? (
          <Animated.View
            style={{ transform: [{ scale: sleepScale }, { rotate: '12deg' }] }}
          >
            <Text style={[styles.mascot, { fontSize: size }]}>{baseEmoji}</Text>
            <WornItemsLayer items={wornItems} size={size} />
          </Animated.View>
        ) : (
          <Animated.View
            style={{
              transform: [
                { translateY: Animated.add(bounce, cheerAnim) },
                { scale: talkScale },
                { rotate: emotion === 'singing' ? singTilt : rotate },
              ],
            }}
          >
            <Text style={[styles.mascot, { fontSize: size }]}>{baseEmoji}</Text>
            <WornItemsLayer items={wornItems} size={size} />
          </Animated.View>
        )}
      </View>
      {bubble && bubbleAlign === 'right' && (
        <View style={styles.bubbleRight}>
          <Text style={styles.bubbleText}>{bubble}</Text>
        </View>
      )}
    </View>
  );
}

// Слои магазина (шляпа/аксессуар/значок) рисуем абсолютно относительно
// центра маскота. Центр текста-эмодзи ≈ (size/2, size/2) от его top-left угла.
function WornItemsLayer({
  items,
  size,
}: {
  items: ReturnType<typeof getShopItem>[];
  size: number;
}) {
  return (
    <>
      {items.map(item => {
        if (!item) return null;
        const layerSize = size * item.scale;
        return (
          <Text
            key={item.id}
            pointerEvents="none"
            style={{
              position: 'absolute',
              fontSize: layerSize,
              lineHeight: layerSize * 1.05,
              left: size / 2 + size * item.offsetX - layerSize / 2,
              top: size / 2 + size * item.offsetY - layerSize / 2,
            }}
          >
            {item.emoji}
          </Text>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mascot: {
    textAlign: 'center',
  },
  bubbleTop: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 10,
    maxWidth: 280,
  },
  bubbleRight: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: 220,
  },
  bubbleText: {
    color: '#1A1A2E',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  singNote: {
    position: 'absolute',
    top: -12,
    alignSelf: 'center',
    left: 0,
    right: 0,
    textAlign: 'center',
  },
});
