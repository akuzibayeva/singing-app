import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { useUserProfile } from '@/hooks/useUserProfile';

// Фаза 7.5 README — режим «с другом». MVP с одной игрой «Кто дольше держит
// ноту». README просил «нет проигравших, но весёлые сравнения» — поэтому
// объявляем длительности и финал «оба молодцы» без явного победителя.

type Phase =
  | 'setup'
  | 'ready' // готовимся к раунду
  | 'countdown' // 3-2-1
  | 'holding' // игрок тянет ноту
  | 'done' // раунд закончен
  | 'results'; // оба сыграли — итог

const HOLD_TOLERANCE = 1.5; // полутонов вокруг первой стабильной ноты
const COUNTDOWN_SEC = 3;

export default function DuelScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const sfx = useSoundEffects();

  const [name1, setName1] = useState(profile.name || 'Я');
  const [name2, setName2] = useState('Друг');
  const [phase, setPhase] = useState<Phase>('setup');
  const [currentPlayer, setCurrentPlayer] = useState<1 | 2>(1);
  const [results, setResults] = useState<{ p1: number; p2: number }>({ p1: 0, p2: 0 });
  const [countdown, setCountdown] = useState(COUNTDOWN_SEC);
  const [holdingSec, setHoldingSec] = useState(0);

  // Фиксируем «опорную ноту» для текущего удержания (первое чистое значение)
  // и стартовое время. Поток pitch смотрит, в той же ли мы окрестности.
  const anchorMidiRef = useRef<number | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const lastSeenRef = useRef<number>(0);
  const phaseRef = useRef<Phase>('setup');
  phaseRef.current = phase;

  const finishRound = useCallback(
    (durationSec: number) => {
      anchorMidiRef.current = null;
      holdStartRef.current = null;
      setHoldingSec(0);
      sfx.ding();
      if (currentPlayer === 1) {
        setResults(r => ({ ...r, p1: durationSec }));
        setPhase('done');
        voice.speak(`${name1}: ${durationSec.toFixed(1)} секунд! Теперь ${name2}!`, {
          rate: 0.95,
        });
      } else {
        setResults(r => ({ ...r, p2: durationSec }));
        setPhase('results');
        const { p1 } = results;
        sfx.fanfare();
        voice.speak(`${name1}: ${p1.toFixed(1)}, ${name2}: ${durationSec.toFixed(1)}. Вы оба молодцы!`, {
          rate: 0.95,
          pitch: 1.2,
        });
        // Стикер за первую дуэль + счётчик.
        const newStickers: string[] = [];
        if (!profile.stickers.includes('duel-first')) newStickers.push('duel-first');
        update({
          duelGamesPlayed: profile.duelGamesPlayed + 1,
          stickers: newStickers.length
            ? [...new Set([...profile.stickers, ...newStickers])]
            : profile.stickers,
          coins: profile.coins + 3,
        });
      }
    },
    [currentPlayer, name1, name2, profile, results, sfx, update, voice],
  );

  const handlePitch = useCallback(
    (p: PitchData | null) => {
      if (phaseRef.current !== 'holding') return;
      const now = Date.now();
      if (p === null) {
        // Тишина дольше 350мс — считаем что нота закончилась.
        if (holdStartRef.current !== null && now - lastSeenRef.current > 350) {
          const dur = (lastSeenRef.current - holdStartRef.current) / 1000;
          finishRound(Math.max(0, dur));
        }
        return;
      }
      lastSeenRef.current = now;
      if (anchorMidiRef.current === null) {
        anchorMidiRef.current = p.midi;
        holdStartRef.current = now;
        return;
      }
      const diff = Math.abs(p.midi - anchorMidiRef.current);
      if (diff > HOLD_TOLERANCE) {
        // Сильно ушёл с ноты — фиксируем сколько удержал.
        const dur = (now - (holdStartRef.current ?? now)) / 1000;
        finishRound(Math.max(0, dur));
        return;
      }
      if (holdStartRef.current !== null) {
        setHoldingSec((now - holdStartRef.current) / 1000);
      }
    },
    [finishRound],
  );

  const audio = useAudioPitch(handlePitch);

  // Управление переходом «countdown → holding».
  // ВАЖНО: deps только [phase]. Если положить `audio` — каждый рендер
  // useAudioPitch возвращает новый объект, useEffect перезапускается,
  // setCountdown(3) снова и снова → таймер навсегда застрял на «3».
  // audio.isListening / audio.start читаем напрямую — они стабильны через ref.
  useEffect(() => {
    if (phase !== 'countdown') return;
    setCountdown(COUNTDOWN_SEC);
    const t = setInterval(() => {
      setCountdown(c => {
        if (c <= 1) {
          clearInterval(t);
          anchorMidiRef.current = null;
          holdStartRef.current = null;
          setHoldingSec(0);
          setPhase('holding');
          if (!audio.isListening) audio.start();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    return () => {
      voice.stop();
      audio.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startRound = (player: 1 | 2) => {
    voice.stop();
    setCurrentPlayer(player);
    const name = player === 1 ? name1 : name2;
    voice.speak(`${name}, набери воздуха и тяни одну ноту как можно дольше!`, {
      rate: 0.95,
      pitch: 1.15,
    });
    setPhase('countdown');
  };

  const reset = () => {
    voice.stop();
    audio.stop();
    setResults({ p1: 0, p2: 0 });
    setCurrentPlayer(1);
    setPhase('setup');
  };

  // ---- Render по фазам ---------------------------------------------------

  if (phase === 'setup') {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>← На карту</Text>
        </TouchableOpacity>

        <View style={styles.heroRow}>
          <Mascot isSpeaking={voice.isSpeaking} size={64} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Дуэль с другом</Text>
            <Text style={styles.sub}>Кто дольше держит ноту?</Text>
          </View>
        </View>

        <Text style={styles.label}>Игрок 1</Text>
        <TextInput value={name1} onChangeText={setName1} style={styles.input} maxLength={12} />
        <Text style={styles.label}>Игрок 2</Text>
        <TextInput value={name2} onChangeText={setName2} style={styles.input} maxLength={12} />

        <TouchableOpacity style={styles.bigBtn} onPress={() => startRound(1)}>
          <Text style={styles.bigBtnText}>Поехали! 🎤</Text>
        </TouchableOpacity>

        <Text style={styles.hint}>
          По очереди — каждый набирает воздуха и тянет одну ноту. Кто дольше — тот и… тоже молодец!
        </Text>
      </ScrollView>
    );
  }

  const playerName = currentPlayer === 1 ? name1 : name2;

  if (phase === 'countdown') {
    return (
      <View style={styles.fullCenter}>
        <Text style={styles.playerTag}>{playerName}, готовься!</Text>
        <Text style={styles.bigCountdown}>{countdown}</Text>
      </View>
    );
  }

  if (phase === 'holding') {
    return (
      <View style={styles.fullCenter}>
        <Mascot size={120} emotion="singing" />
        <Text style={styles.playerTag}>{playerName}, тяни ноту!</Text>
        <HoldingBar seconds={holdingSec} />
        <Text style={styles.holdSec}>{holdingSec.toFixed(1)}с</Text>
      </View>
    );
  }

  if (phase === 'done') {
    return (
      <View style={styles.fullCenter}>
        <Mascot size={120} emotion="happy" />
        <Text style={styles.title}>{name1}: {results.p1.toFixed(1)}с</Text>
        <Text style={[styles.sub, { marginTop: 6 }]}>Теперь {name2}!</Text>
        <TouchableOpacity style={styles.bigBtn} onPress={() => startRound(2)}>
          <Text style={styles.bigBtnText}>Старт второго 🎤</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // results
  const diff = Math.abs(results.p1 - results.p2);
  const compare =
    diff < 0.4
      ? 'почти ровно!'
      : results.p1 > results.p2
        ? `${name1} чуть дольше`
        : `${name2} чуть дольше`;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.heroRow}>
        <Mascot isSpeaking={voice.isSpeaking} size={80} emotion="cheering" />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Вы оба молодцы! 🎉</Text>
          <Text style={styles.sub}>{compare}</Text>
        </View>
      </View>

      <View style={styles.resultRow}>
        <ResultCard name={name1} sec={results.p1} accent="#2ECC71" />
        <ResultCard name={name2} sec={results.p2} accent="#3498DB" />
      </View>

      <TouchableOpacity style={styles.bigBtn} onPress={reset}>
        <Text style={styles.bigBtnText}>Ещё раунд 🔁</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.exitBtn} onPress={() => router.back()}>
        <Text style={styles.exitBtnText}>На карту</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function HoldingBar({ seconds }: { seconds: number }) {
  // Шкала до 10 секунд — большего ребёнку и не надо. Дальше просто заполнено.
  const pct = Math.min(100, (seconds / 10) * 100);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: pct,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [pct, anim]);
  const width = anim.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] as any });
  return (
    <View style={styles.barOuter}>
      <Animated.View style={[styles.barInner, { width: width as any }]} />
    </View>
  );
}

function ResultCard({ name, sec, accent }: { name: string; sec: number; accent: string }) {
  return (
    <View style={[styles.resultCard, { borderColor: accent + 'AA' }]}>
      <Text style={[styles.resultName, { color: accent }]}>{name}</Text>
      <Text style={styles.resultSec}>{sec.toFixed(1)}с</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingBottom: 60,
    backgroundColor: '#1E1E2E',
    minHeight: '100%',
  },
  fullCenter: {
    flex: 1,
    backgroundColor: '#1E1E2E',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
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
  label: { color: '#B0B0C8', fontSize: 13, marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: '#2C2C42',
    color: '#FFF',
    fontSize: 18,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3A3A55',
  },
  bigBtn: {
    backgroundColor: '#E94560',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 22,
  },
  bigBtnText: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  exitBtn: { alignItems: 'center', paddingVertical: 14, marginTop: 6 },
  exitBtnText: { color: '#FFFFFFAA', fontSize: 14 },
  hint: { color: '#B0B0C8', fontSize: 13, marginTop: 16, textAlign: 'center', lineHeight: 18 },
  playerTag: { color: '#FFF', fontSize: 22, fontWeight: '800', marginVertical: 12 },
  bigCountdown: { color: '#E94560', fontSize: 120, fontWeight: '900' },
  holdSec: { color: '#FFEC8B', fontSize: 42, fontWeight: '900', marginTop: 12 },
  barOuter: {
    width: '80%',
    height: 18,
    backgroundColor: '#2C2C42',
    borderRadius: 9,
    marginTop: 20,
    overflow: 'hidden',
  },
  barInner: { height: '100%', backgroundColor: '#2ECC71', borderRadius: 9 },
  resultRow: { flexDirection: 'row', gap: 14, marginTop: 14 },
  resultCard: {
    flex: 1,
    backgroundColor: '#2C2C42',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 2,
  },
  resultName: { fontSize: 18, fontWeight: '800' },
  resultSec: { color: '#FFF', fontSize: 32, fontWeight: '900', marginTop: 6 },
});
