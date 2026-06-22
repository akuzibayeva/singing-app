import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useKaraoke } from '@/hooks/useKaraoke';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useSelectedSong } from '@/hooks/useSelectedSong';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { useUserProfile } from '@/hooks/useUserProfile';
import { adaptNotes } from '@/utils/songAdaptation';
import type { Song } from '@/constants/songs';

// Фаза 7.3 README — режим концерта. Чёрная сцена, прожекторы, конферансье,
// конфетти на хорошие ноты, овации в конце. Работает поверх существующего
// useKaraoke + useAudioPitch — никакой новой логики оценки.

const STAR_THRESHOLDS = { three: 0.85, two: 0.55, one: 0.2 };
const CONFETTI_EMOJI = ['🎉', '✨', '⭐', '🌟', '🎊'];

type Phase = 'curtain' | 'announce' | 'singing' | 'ovation';

export default function ConcertScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const sfx = useSoundEffects();
  const { song: baseSong } = useSelectedSong();

  // Адаптация по диапазону + слабым нотам — как в free-play, чтобы и тут
  // ребёнок попадал чаще, а концерт ощущался успехом.
  const song = useMemo<Song>(() => {
    const childNotes = baseSong.notes.filter(n => !n.byMascot);
    const adapted = adaptNotes(childNotes, profile.stats.hitsByMidi, profile.vocalRange);
    let i = 0;
    return {
      ...baseSong,
      notes: baseSong.notes.map(n =>
        n.byMascot ? n : { ...n, midi: adapted.notes[i++].midi },
      ),
    };
  }, [baseSong, profile.stats.hitsByMidi, profile.vocalRange]);

  const karaoke = useKaraoke(song);
  const [phase, setPhase] = useState<Phase>('curtain');
  const [confetti, setConfetti] = useState<Array<{ id: number; emoji: string; left: number }>>([]);
  const hitsCountedRef = useRef(0);

  const handlePitch = useCallback(
    (p: PitchData | null) => {
      if (phase === 'singing' && karaoke.state.isPlaying) {
        karaoke.registerPitch(p?.midi ?? null);
      }
    },
    [phase, karaoke],
  );

  const audio = useAudioPitch(handlePitch);

  // Wake lock — на время сцены экран не должен гаснуть. Браузер сам сбросит
  // лок, если вкладка ушла в фон, поэтому возвращение требует release.
  const wakeRef = useRef<any>(null);
  useEffect(() => {
    (async () => {
      try {
        if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
          wakeRef.current = await (navigator as any).wakeLock.request('screen');
        }
      } catch {}
    })();
    return () => {
      try {
        wakeRef.current?.release?.();
      } catch {}
    };
  }, []);

  // Когда новая нота попала в hits — пуляем конфетти. Сравниваем с прошлым
  // числом попаданий, чтобы реагировать на КАЖДОЕ новое попадание.
  useEffect(() => {
    const totalHits = karaoke.state.hits.filter(Boolean).length;
    if (totalHits > hitsCountedRef.current) {
      hitsCountedRef.current = totalHits;
      const id = Date.now() + Math.random();
      const emoji = CONFETTI_EMOJI[Math.floor(Math.random() * CONFETTI_EMOJI.length)];
      const left = 10 + Math.random() * 80;
      setConfetti(prev => [...prev, { id, emoji, left }]);
      setTimeout(() => setConfetti(prev => prev.filter(c => c.id !== id)), 1200);
    }
  }, [karaoke.state.hits]);

  // Анимация занавеса (раскрывается в начале).
  const curtain = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
    voice.stop();
    setTimeout(() => {
      // Раскрываем занавес.
      Animated.timing(curtain, {
        toValue: 1,
        duration: 1500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(() => {
        // Конферансье объявляет ребёнка.
        setPhase('announce');
        const name = profile.name || 'наш певец';
        voice.speak(`Дамы и господа! На сцене — ${name}! Песня «${song.title}».`, {
          rate: 0.92,
          pitch: 1.2,
          onEnd: () => {
            setPhase('singing');
            karaoke.play();
            audio.start();
          },
        });
      });
    }, 400);
    return () => {
      voice.stop();
      audio.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Финал — когда karaoke закончил.
  useEffect(() => {
    if (!karaoke.state.finished) return;
    if (phase === 'ovation') return;
    setPhase('ovation');
    audio.stop();
    const score = karaoke.state.score / 100; // 0..1
    const stars =
      score >= STAR_THRESHOLDS.three ? 3 : score >= STAR_THRESHOLDS.two ? 2 : score >= STAR_THRESHOLDS.one ? 1 : 0;
    sfx.fanfare();
    voice.speak(stars >= 2 ? 'Браво! Браво! Зрители в восторге!' : 'Молодец, что вышел на сцену! Зрители аплодируют!', {
      rate: 0.95,
      pitch: 1.25,
    });
    // Обновляем профиль один раз — стикер за первый концерт и счётчик.
    const newStickers: string[] = [];
    if (!profile.stickers.includes('concert-first')) newStickers.push('concert-first');
    update({
      concertCompletions: profile.concertCompletions + 1,
      totalStars: profile.totalStars + stars,
      coins: profile.coins + stars * 2,
      stickers: newStickers.length
        ? [...new Set([...profile.stickers, ...newStickers])]
        : profile.stickers,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [karaoke.state.finished]);

  const stars =
    karaoke.state.score / 100 >= STAR_THRESHOLDS.three
      ? 3
      : karaoke.state.score / 100 >= STAR_THRESHOLDS.two
        ? 2
        : karaoke.state.score / 100 >= STAR_THRESHOLDS.one
          ? 1
          : 0;

  // Прожекторы — два полупрозрачных пятна, медленно качаются.
  const spotlightL = useRef(new Animated.Value(0)).current;
  const spotlightR = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const make = (val: Animated.Value, dur: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(val, { toValue: 1, duration: dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(val, { toValue: 0, duration: dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      );
    const l = make(spotlightL, 3200);
    const r = make(spotlightR, 2800);
    l.start();
    r.start();
    return () => {
      l.stop();
      r.stop();
    };
  }, [spotlightL, spotlightR]);

  const leftCurtainTr = curtain.interpolate({ inputRange: [0, 1], outputRange: ['0%', '-50%'] as any });
  const rightCurtainTr = curtain.interpolate({ inputRange: [0, 1], outputRange: ['0%', '50%'] as any });

  return (
    <View style={styles.root}>
      {/* Прожекторы поверх фона */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.spotlight,
          { left: 40 },
          {
            transform: [
              { translateX: spotlightL.interpolate({ inputRange: [0, 1], outputRange: [-20, 20] }) },
              { translateY: spotlightL.interpolate({ inputRange: [0, 1], outputRange: [-10, 10] }) },
            ],
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.spotlight,
          { right: 40 },
          {
            transform: [
              { translateX: spotlightR.interpolate({ inputRange: [0, 1], outputRange: [20, -20] }) },
              { translateY: spotlightR.interpolate({ inputRange: [0, 1], outputRange: [-10, 10] }) },
            ],
          },
        ]}
      />

      {/* Кнопка выхода */}
      <TouchableOpacity style={styles.exitBtn} onPress={() => router.back()}>
        <Text style={styles.exitBtnText}>✕</Text>
      </TouchableOpacity>

      <View style={styles.stage}>
        <Mascot
          size={140}
          isSpeaking={voice.isSpeaking}
          emotion={phase === 'ovation' ? 'cheering' : 'singing'}
        />

        {phase === 'singing' && karaoke.state.current && (
          <View style={styles.lyricBox}>
            <Text style={styles.lyric}>{karaoke.state.current.lyric}</Text>
          </View>
        )}

        {phase === 'ovation' && (
          <View style={styles.ovationBox}>
            <Text style={styles.starsRow}>{'⭐'.repeat(Math.max(1, stars))}</Text>
            <Text style={styles.ovationTitle}>Браво!</Text>
            <Text style={styles.ovationScore}>{karaoke.state.score}% попаданий</Text>
            <TouchableOpacity style={styles.exitFinalBtn} onPress={() => router.back()}>
              <Text style={styles.exitFinalBtnText}>Поклониться зрителям 🙇</Text>
            </TouchableOpacity>
          </View>
        )}

        {phase === 'announce' && (
          <Text style={styles.announce}>🎤 Объявление!</Text>
        )}

        {audio.error && phase === 'singing' && (
          <Text style={styles.errorText}>{audio.error}</Text>
        )}
      </View>

      {/* Конфетти — простые эмодзи, падают сверху */}
      {confetti.map(c => (
        <FallingEmoji key={c.id} emoji={c.emoji} left={c.left} />
      ))}

      {/* Занавес — две красные шторы, в начале закрыты, раскрываются */}
      <Animated.View
        pointerEvents="none"
        style={[styles.curtain, styles.curtainLeft, { transform: [{ translateX: leftCurtainTr as any }] }]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.curtain, styles.curtainRight, { transform: [{ translateX: rightCurtainTr as any }] }]}
      />
    </View>
  );
}

function FallingEmoji({ emoji, left }: { emoji: string; left: number }) {
  const fall = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fall, {
      toValue: 1,
      duration: 1100,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [fall]);
  const translateY = fall.interpolate({ inputRange: [0, 1], outputRange: [-40, 400] });
  const opacity = fall.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] });
  return (
    <Animated.Text
      style={{
        position: 'absolute',
        top: 80,
        left: `${left}%`,
        fontSize: 32,
        transform: [{ translateY }],
        opacity,
        zIndex: 5,
      }}
    >
      {emoji}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0612' },
  spotlight: {
    position: 'absolute',
    top: 60,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: '#FFEC8B22',
    shadowColor: '#FFEC8B',
    shadowOpacity: 0.6,
    shadowRadius: 60,
  },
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
    zIndex: 20,
  },
  exitBtnText: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    zIndex: 2,
  },
  lyricBox: {
    backgroundColor: '#00000099',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 18,
    marginTop: 22,
    borderWidth: 1,
    borderColor: '#FFEC8B66',
  },
  lyric: { color: '#FFF', fontSize: 28, fontWeight: '800', letterSpacing: 1 },
  announce: { color: '#FFEC8B', fontSize: 16, marginTop: 18, fontWeight: '700' },
  ovationBox: { alignItems: 'center', marginTop: 24 },
  starsRow: { fontSize: 36, letterSpacing: 4 },
  ovationTitle: { color: '#FFEC8B', fontSize: 32, fontWeight: '900', marginTop: 8 },
  ovationScore: { color: '#FFF', fontSize: 16, marginTop: 4 },
  exitFinalBtn: {
    marginTop: 20,
    backgroundColor: '#FFEC8B',
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 14,
  },
  exitFinalBtnText: { color: '#1E1E2E', fontSize: 16, fontWeight: '800' },
  errorText: { color: '#E74C3C', marginTop: 10 },
  curtain: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '50%',
    backgroundColor: '#7A0F1E',
    borderColor: '#4A0612',
    zIndex: 10,
  },
  curtainLeft: { left: 0, borderRightWidth: 2 },
  curtainRight: { right: 0, borderLeftWidth: 2 },
});
