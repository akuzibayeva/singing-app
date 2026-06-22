import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useAmbient } from '@/hooks/useAmbient';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { AMBIENTS, type Ambient, getAmbient } from '@/constants/ambients';

// Фаза 3.4 README — звуки природы + режим медитации. Три «уровня» экрана:
// select (нет фона) → scene (фон играет) → meditate (фон + mic + таймер).

const MEDITATION_DURATIONS: { label: string; sec: number }[] = [
  { label: '3 мин', sec: 180 },
  { label: '5 мин', sec: 300 },
  { label: '10 мин', sec: 600 },
];

export default function NatureScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const ambient = useAmbient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [meditation, setMeditation] = useState<{ totalSec: number; startedAt: number } | null>(
    null,
  );

  const active = activeId ? getAmbient(activeId) : null;

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  // Стоп всех звуков при размонтировании. Если выйдешь с активным фоном —
  // ambient сам остановится через useAmbient cleanup, но voice/mic нужно явно.
  useEffect(() => {
    return () => {
      voice.stop();
      ambient.stop();
    };
  }, []);

  const startScene = useCallback(
    async (a: Ambient) => {
      voice.stop();
      setMeditation(null);
      setActiveId(a.id);
      await ambient.play(a.id);
      // Без setTimeout — iPhone Safari теряет user-gesture при задержке.
      // Голос может слегка наложиться на старт ambient'а — это лучше,
      // чем «ребёнок ничего не услышал».
      voice.speak(a.intro, { rate: 0.95, pitch: 1.1 });
    },
    [ambient, voice],
  );

  const exitScene = useCallback(() => {
    voice.stop();
    ambient.stop();
    setMeditation(null);
    setActiveId(null);
  }, [ambient, voice]);

  const startMeditation = useCallback(
    (sec: number) => {
      if (!active) return;
      voice.stop();
      voice.speak(active.meditationHint, { rate: 0.92 });
      setMeditation({ totalSec: sec, startedAt: Date.now() });
    },
    [active, voice],
  );

  const finishMeditation = useCallback(() => {
    const newStickers: string[] = [];
    if (!profile.stickers.includes('meditation-first')) {
      newStickers.push('meditation-first');
    }
    update({
      stickers: newStickers.length
        ? [...new Set([...profile.stickers, ...newStickers])]
        : profile.stickers,
      coins: profile.coins + 3,
    });
    voice.speak('Молодец! Ты так спокойно пел. Маскот уже засыпает.', {
      rate: 0.9,
      pitch: 1.1,
    });
    setMeditation(null);
  }, [profile, update, voice]);

  // Экран выбора сцены.
  if (!active) {
    return (
      <ScrollView contentContainerStyle={selectStyles.container}>
        <TouchableOpacity style={selectStyles.backBtn} onPress={() => router.back()}>
          <Text style={selectStyles.backBtnText}>← На карту</Text>
        </TouchableOpacity>

        <View style={selectStyles.heroRow}>
          <Mascot isSpeaking={voice.isSpeaking} size={64} />
          <View style={{ flex: 1 }}>
            <Text style={selectStyles.title}>Звуки природы</Text>
            <Text style={selectStyles.sub}>Выбери сцену и расслабься</Text>
          </View>
        </View>

        <View style={selectStyles.grid}>
          {AMBIENTS.map(a => (
            <TouchableOpacity
              key={a.id}
              style={[selectStyles.card, { backgroundColor: a.bgSoft, borderColor: a.accent }]}
              onPress={() => startScene(a)}
              activeOpacity={0.85}
            >
              <Text style={selectStyles.cardEmoji}>{a.emoji}</Text>
              <Text style={selectStyles.cardName}>{a.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    );
  }

  // Активная сцена — фон играет.
  return (
    <View style={[sceneStyles.root, { backgroundColor: active.bg }]}>
      <TouchableOpacity style={sceneStyles.exitBtn} onPress={exitScene}>
        <Text style={sceneStyles.exitBtnText}>✕</Text>
      </TouchableOpacity>

      <View style={sceneStyles.center}>
        <Text style={sceneStyles.sceneEmoji}>{active.emoji}</Text>
        <Text style={sceneStyles.sceneName}>{active.name}</Text>

        {meditation ? (
          <Meditation
            ambient={active}
            totalSec={meditation.totalSec}
            startedAt={meditation.startedAt}
            onFinish={finishMeditation}
            onCancel={() => setMeditation(null)}
          />
        ) : (
          <Idle ambient={active} onStartMeditation={startMeditation} onChangeScene={exitScene} />
        )}
      </View>
    </View>
  );
}

interface IdleProps {
  ambient: Ambient;
  onStartMeditation: (sec: number) => void;
  onChangeScene: () => void;
}

function Idle({ ambient, onStartMeditation, onChangeScene }: IdleProps) {
  return (
    <View style={{ alignItems: 'center', gap: 18, marginTop: 24 }}>
      <Mascot size={96} emotion="idle" />
      <Text style={[sceneStyles.hint, { color: ambient.accent }]}>{ambient.meditationHint}</Text>
      <Text style={sceneStyles.meditateTitle}>Медитация — гуди вместе с фоном</Text>
      <View style={sceneStyles.durRow}>
        {MEDITATION_DURATIONS.map(d => (
          <TouchableOpacity
            key={d.sec}
            style={[sceneStyles.durBtn, { borderColor: ambient.accent }]}
            onPress={() => onStartMeditation(d.sec)}
          >
            <Text style={[sceneStyles.durBtnText, { color: ambient.accent }]}>{d.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity style={sceneStyles.changeBtn} onPress={onChangeScene}>
        <Text style={sceneStyles.changeBtnText}>← Сменить сцену</Text>
      </TouchableOpacity>
    </View>
  );
}

interface MeditationProps {
  ambient: Ambient;
  totalSec: number;
  startedAt: number;
  onFinish: () => void;
  onCancel: () => void;
}

function Meditation({ ambient, totalSec, startedAt, onFinish, onCancel }: MeditationProps) {
  const [remainSec, setRemainSec] = useState(totalSec);
  const [voiceLevel, setVoiceLevel] = useState(0);

  // «Дышащий» круг — расширяется ~4 сек, сжимается ~4 сек, бесконечно.
  const breath = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: 4000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: 4000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // Таймер. Использую startedAt (а не setInterval-счётчик), чтобы при любом
  // сбое RAF/таймера время не «убежало».
  useEffect(() => {
    const t = setInterval(() => {
      const passed = Math.floor((Date.now() - startedAt) / 1000);
      const left = Math.max(0, totalSec - passed);
      setRemainSec(left);
      if (left === 0) {
        clearInterval(t);
        onFinish();
      }
    }, 250);
    return () => clearInterval(t);
  }, [startedAt, totalSec, onFinish]);

  // Микрофон + pitch — нужен только сам факт того, что ребёнок гудит,
  // чтобы дать ему визуальный фидбек (кольцо ярчает на голос).
  const pitch = useAudioPitch(useCallback((p: PitchData | null) => {
    setVoiceLevel(p ? Math.min(1, (p.clarity ?? 0)) : 0);
  }, []));
  useEffect(() => {
    pitch.start();
    return () => pitch.stop();
  }, []);

  const baseScale = breath.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.25] });
  // Дополнительное «дрожание» кольца от голоса.
  const voiceScale = 1 + voiceLevel * 0.15;

  const mm = Math.floor(remainSec / 60);
  const ss = remainSec % 60;

  return (
    <View style={{ alignItems: 'center', marginTop: 16 }}>
      <View style={sceneStyles.breathBox}>
        <Animated.View
          style={[
            sceneStyles.breathRing,
            {
              borderColor: ambient.accent,
              transform: [{ scale: Animated.multiply(baseScale, new Animated.Value(voiceScale)) }],
              opacity: 0.35 + voiceLevel * 0.5,
            },
          ]}
        />
        <Animated.View
          style={[
            sceneStyles.breathInner,
            {
              backgroundColor: ambient.accent + '33',
              borderColor: ambient.accent,
              transform: [{ scale: baseScale }],
            },
          ]}
        />
        <Text style={sceneStyles.breathHint}>
          {voiceLevel > 0.4 ? 'Так хорошо!' : 'Гуди мммм...'}
        </Text>
      </View>

      <Text style={[sceneStyles.timer, { color: ambient.accent }]}>
        {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
      </Text>

      <TouchableOpacity style={sceneStyles.cancelBtn} onPress={onCancel}>
        <Text style={sceneStyles.cancelBtnText}>Завершить раньше</Text>
      </TouchableOpacity>
    </View>
  );
}

const selectStyles = StyleSheet.create({
  container: {
    padding: 20,
    paddingBottom: 60,
    backgroundColor: '#1E1E2E',
    minHeight: '100%',
  },
  backBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: '#3A3A55',
    borderRadius: 12,
    marginBottom: 12,
  },
  backBtnText: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  title: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  sub: { color: '#B0B0C8', fontSize: 14, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'space-between' },
  card: {
    width: '47%',
    aspectRatio: 1,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  cardEmoji: { fontSize: 64 },
  cardName: { color: '#FFF', fontSize: 16, fontWeight: '700', marginTop: 8 },
});

const sceneStyles = StyleSheet.create({
  root: { flex: 1 },
  exitBtn: {
    position: 'absolute',
    top: 50,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#00000088',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  exitBtnText: { color: '#FFF', fontSize: 20, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  sceneEmoji: { fontSize: 96 },
  sceneName: { color: '#FFF', fontSize: 26, fontWeight: '800', marginTop: 6 },
  hint: { fontSize: 16, textAlign: 'center', fontWeight: '600' },
  meditateTitle: { color: '#FFF', fontSize: 15, marginTop: 8, opacity: 0.85 },
  durRow: { flexDirection: 'row', gap: 12 },
  durBtn: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 2,
    backgroundColor: '#00000044',
  },
  durBtnText: { fontSize: 16, fontWeight: '700' },
  changeBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  changeBtnText: { color: '#FFFFFFAA', fontSize: 14 },
  breathBox: { width: 240, height: 240, alignItems: 'center', justifyContent: 'center' },
  breathRing: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 3,
  },
  breathInner: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 2,
  },
  breathHint: { color: '#FFF', fontSize: 16, fontWeight: '600', zIndex: 2 },
  timer: { fontSize: 38, fontWeight: '800', marginTop: 16, letterSpacing: 2 },
  cancelBtn: { paddingVertical: 10, paddingHorizontal: 16, marginTop: 14 },
  cancelBtnText: { color: '#FFFFFFAA', fontSize: 14 },
});
