import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useVoicePlayer, type VoiceInstrument } from '@/hooks/useVoicePlayer';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { Mascot } from '@/components/Mascot';
import { PianoKeyboard } from '@/components/PianoKeyboard';

type ModeId = 'high-low' | 'note' | 'instrument' | 'interval';

interface ModeDef {
  id: ModeId;
  emoji: string;
  name: string;
  hint: string;
}

const MODES: ModeDef[] = [
  { id: 'high-low', emoji: '🐻🐭', name: 'Выше-ниже', hint: 'Послушай и выбери: высокая нота или низкая?' },
  { id: 'note', emoji: '🎹', name: 'Какая нота?', hint: 'Послушай и нажми эту ноту на клавишах.' },
  { id: 'instrument', emoji: '🎻', name: 'Инструмент', hint: 'Послушай и угадай — какой инструмент играет?' },
  { id: 'interval', emoji: '📏', name: 'Близко-далеко', hint: 'Две ноты подряд. Они близко друг к другу или далеко?' },
];

const NOTE_KEYS_MIDI = [60, 62, 64, 65, 67]; // До-Ре-Ми-Фа-Соль (5 белых клавиш)

interface InstrumentDef {
  id: VoiceInstrument;
  emoji: string;
  name: string;
}

const INSTRUMENTS: InstrumentDef[] = [
  { id: 'acoustic_grand_piano', emoji: '🎹', name: 'Пианино' },
  { id: 'flute', emoji: '🪈', name: 'Флейта' },
  { id: 'acoustic_guitar_nylon', emoji: '🎸', name: 'Гитара' },
  { id: 'violin', emoji: '🎻', name: 'Скрипка' },
];

interface Round {
  // Что играем
  midi: number;
  midi2?: number; // для interval
  instrument: VoiceInstrument;
  // Правильный ответ — формат зависит от режима
  correct: string;
}

function genRound(mode: ModeId): Round {
  if (mode === 'high-low') {
    const isHigh = Math.random() > 0.5;
    return {
      midi: isHigh ? 76 : 48, // E5 vs C3 — заметный контраст
      instrument: 'acoustic_grand_piano',
      correct: isHigh ? 'high' : 'low',
    };
  }
  if (mode === 'note') {
    const m = NOTE_KEYS_MIDI[Math.floor(Math.random() * NOTE_KEYS_MIDI.length)];
    return { midi: m, instrument: 'acoustic_grand_piano', correct: String(m) };
  }
  if (mode === 'instrument') {
    const inst = INSTRUMENTS[Math.floor(Math.random() * INSTRUMENTS.length)];
    return { midi: 67, instrument: inst.id, correct: inst.id };
  }
  // interval
  const isClose = Math.random() > 0.5;
  const closeOff = [2, 3, 4][Math.floor(Math.random() * 3)];
  const farOff = [9, 12, 14][Math.floor(Math.random() * 3)];
  const base = 60;
  return {
    midi: base,
    midi2: base + (isClose ? closeOff : farOff),
    instrument: 'acoustic_grand_piano',
    correct: isClose ? 'close' : 'far',
  };
}

export default function EarTrainingScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const sfx = useSoundEffects();

  // Один хук на инструмент. Каждый создаёт свой AudioContext и грузит свой
  // soundfont — на загрузку ≈300–600 КБ. Преложим только активный, чтобы
  // не тащить всё сразу.
  const piano = useVoicePlayer('acoustic_grand_piano');
  const flute = useVoicePlayer('flute');
  const guitar = useVoicePlayer('acoustic_guitar_nylon');
  const violin = useVoicePlayer('violin');
  const playerByInstrument: Record<VoiceInstrument, ReturnType<typeof useVoicePlayer>> = {
    acoustic_grand_piano: piano,
    flute,
    acoustic_guitar_nylon: guitar,
    violin,
    // unused, но нужно для типа
    choir_aahs: piano,
    voice_oohs: piano,
  };

  const [mode, setMode] = useState<ModeId>('high-low');
  const [round, setRound] = useState<Round>(() => genRound('high-low'));
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<'correct' | 'wrong' | null>(null);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);

  const greetedRef = useRef(false);
  // setTimeout для авто-перехода, чтобы можно было отменить если пользователь
  // быстро жмёт «Дальше» вручную.
  const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearNextTimer = useCallback(() => {
    if (nextTimerRef.current) {
      clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () => voice.speak('Это игра для ушек! Нажми «Послушай» и попробуй угадать.', { rate: 0.95 }),
      400,
    );
    piano.preload();
    return () => {
      clearTimeout(t);
      voice.stop();
      clearNextTimer();
    };
  }, []);

  const playRound = useCallback(
    async (r: Round) => {
      const player = playerByInstrument[r.instrument] ?? piano;
      await player.preload();
      if (r.midi2 != null) {
        // Интервал: две ноты подряд с паузой 450 мс.
        player.play(r.midi, 0.6);
        await new Promise(res => setTimeout(res, 450));
        player.play(r.midi2, 0.6);
      } else {
        player.play(r.midi, 0.9);
      }
    },
    [piano, playerByInstrument],
  );

  const newRound = useCallback(
    (m: ModeId, autoPlay = true) => {
      clearNextTimer();
      const r = genRound(m);
      setRound(r);
      setPicked(null);
      setResult(null);
      if (autoPlay) {
        // Маленькая задержка — даёт UI обновиться и подгрузить инструмент.
        setTimeout(() => playRound(r), 250);
      }
    },
    [clearNextTimer, playRound],
  );

  const switchMode = useCallback(
    (m: ModeId) => {
      voice.stop();
      setMode(m);
      newRound(m, false);
      const def = MODES.find(x => x.id === m);
      if (def) voice.speak(def.hint, { rate: 0.95 });
    },
    [newRound, voice],
  );

  const handleAnswer = useCallback(
    (answer: string) => {
      if (result) return; // уже ответили
      setPicked(answer);
      setAttempts(a => a + 1);
      const correct = answer === round.correct;
      if (correct) {
        setResult('correct');
        setScore(s => s + 1);
        setStreak(s => s + 1);
        sfx.cheer();
        voice.speak('Точно! Молодец!', { rate: 0.95 });
        // Авто-следующий раунд через 1.3 сек — ребёнку легче, чем искать кнопку.
        nextTimerRef.current = setTimeout(() => newRound(mode, true), 1300);
      } else {
        setResult('wrong');
        setStreak(0);
        sfx.ding();
        voice.speak('Почти! Послушай правильный ответ.', { rate: 0.95 });
        // Доиграем правильный ответ, кнопка «Дальше» появится сама.
        setTimeout(() => playRound(round), 500);
      }
    },
    [mode, newRound, playRound, result, round, sfx, voice],
  );

  // Стикеры за достижения слуха.
  useEffect(() => {
    if (streak >= 5 && !profile.stickers.includes('ear-streak-5')) {
      update({
        stickers: [...profile.stickers, 'ear-streak-5'],
        totalStars: profile.totalStars + 5,
      });
    }
  }, [streak, profile.stickers, profile.totalStars, update]);

  useEffect(() => {
    if (score >= 10 && !profile.stickers.includes('ear-10')) {
      update({
        stickers: [...profile.stickers, 'ear-10'],
        totalStars: profile.totalStars + 10,
      });
    }
  }, [score, profile.stickers, profile.totalStars, update]);

  const exit = useCallback(() => {
    clearNextTimer();
    voice.stop();
    router.back();
  }, [clearNextTimer, voice]);

  const currentMode = MODES.find(m => m.id === mode)!;
  const correctMidiToShow =
    result === 'wrong' && (mode === 'note' || mode === 'high-low') ? round.midi : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={exit} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Слух</Text>
        <View style={styles.scoreBadge}>
          <Text style={styles.scoreBadgeText}>{score} / {attempts}</Text>
        </View>
      </View>

      <Mascot
        isSpeaking={voice.isSpeaking}
        size={56}
        emotion={result === 'correct' ? 'cheering' : result === 'wrong' ? 'sad' : 'idle'}
      />

      <View style={styles.modeRow}>
        {MODES.map(m => (
          <TouchableOpacity
            key={m.id}
            style={[styles.modeChip, m.id === mode && styles.modeChipActive]}
            onPress={() => switchMode(m.id)}
          >
            <Text style={styles.modeEmoji}>{m.emoji}</Text>
            <Text style={[styles.modeName, m.id === mode && styles.modeNameActive]}>{m.name}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.questionCard}>
        <Text style={styles.questionHint}>{currentMode.hint}</Text>
        <TouchableOpacity style={styles.playBtn} onPress={() => playRound(round)}>
          <Text style={styles.playBtnText}>🔊 Послушай ещё</Text>
        </TouchableOpacity>
      </View>

      {streak >= 2 && (
        <Text style={styles.streakText}>🔥 {streak} подряд!</Text>
      )}

      {/* Зона ответов — для каждого режима своя. */}
      {mode === 'high-low' && (
        <View style={styles.answerRow}>
          <AnswerBigBtn
            emoji="🐻"
            label="Низко"
            color="#3498DB"
            isCorrect={picked === 'low' && result === 'correct'}
            isWrong={picked === 'low' && result === 'wrong'}
            isHinted={result === 'wrong' && round.correct === 'low'}
            onPress={() => handleAnswer('low')}
            disabled={!!result}
          />
          <AnswerBigBtn
            emoji="🐭"
            label="Высоко"
            color="#E94560"
            isCorrect={picked === 'high' && result === 'correct'}
            isWrong={picked === 'high' && result === 'wrong'}
            isHinted={result === 'wrong' && round.correct === 'high'}
            onPress={() => handleAnswer('high')}
            disabled={!!result}
          />
        </View>
      )}

      {mode === 'note' && (
        <PianoKeyboard
          midis={NOTE_KEYS_MIDI}
          onPress={m => handleAnswer(String(m))}
          correctMidi={
            result === 'correct'
              ? round.midi
              : result === 'wrong'
                ? round.midi
                : null
          }
          wrongMidi={result === 'wrong' && picked != null ? Number(picked) : null}
          pickedMidi={picked != null ? Number(picked) : null}
          disabled={!!result}
        />
      )}

      {mode === 'instrument' && (
        <View style={styles.instrumentGrid}>
          {INSTRUMENTS.map(inst => (
            <AnswerBigBtn
              key={inst.id}
              emoji={inst.emoji}
              label={inst.name}
              color="#9B59B6"
              isCorrect={picked === inst.id && result === 'correct'}
              isWrong={picked === inst.id && result === 'wrong'}
              isHinted={result === 'wrong' && round.correct === inst.id}
              onPress={() => handleAnswer(inst.id)}
              disabled={!!result}
              compact
            />
          ))}
        </View>
      )}

      {mode === 'interval' && (
        <View style={styles.answerRow}>
          <AnswerBigBtn
            emoji="🤏"
            label="Близко"
            color="#2ECC71"
            isCorrect={picked === 'close' && result === 'correct'}
            isWrong={picked === 'close' && result === 'wrong'}
            isHinted={result === 'wrong' && round.correct === 'close'}
            onPress={() => handleAnswer('close')}
            disabled={!!result}
          />
          <AnswerBigBtn
            emoji="🌍"
            label="Далеко"
            color="#F39C12"
            isCorrect={picked === 'far' && result === 'correct'}
            isWrong={picked === 'far' && result === 'wrong'}
            isHinted={result === 'wrong' && round.correct === 'far'}
            onPress={() => handleAnswer('far')}
            disabled={!!result}
          />
        </View>
      )}

      {result === 'wrong' && (
        <TouchableOpacity
          style={[styles.nextBtn, styles.nextBtnPrimary]}
          onPress={() => newRound(mode, true)}
        >
          <Text style={styles.nextBtnText}>Дальше →</Text>
        </TouchableOpacity>
      )}

      {(piano.loading || flute.loading || guitar.loading || violin.loading) && (
        <Text style={styles.smallText}>Готовлю звуки…</Text>
      )}
    </ScrollView>
  );
}

function AnswerBigBtn({
  emoji,
  label,
  color,
  onPress,
  isCorrect,
  isWrong,
  isHinted,
  disabled,
  compact,
}: {
  emoji: string;
  label: string;
  color: string;
  onPress: () => void;
  isCorrect?: boolean;
  isWrong?: boolean;
  // Когда ребёнок ошибся, подсветим правильный ответ зелёной рамкой.
  isHinted?: boolean;
  disabled?: boolean;
  compact?: boolean;
}) {
  const bg = isCorrect
    ? '#2ECC71'
    : isWrong
      ? '#E94560'
      : isHinted
        ? '#1F6A3D'
        : color;
  const borderColor = isHinted ? '#2ECC71' : 'transparent';
  return (
    <TouchableOpacity
      style={[
        styles.bigBtn,
        compact && styles.bigBtnCompact,
        { backgroundColor: bg, borderColor, borderWidth: isHinted ? 3 : 0 },
        disabled && !isCorrect && !isWrong && !isHinted && { opacity: 0.55 },
      ]}
      onPress={onPress}
      activeOpacity={0.7}
      disabled={disabled}
    >
      <Text style={[styles.bigBtnEmoji, compact && { fontSize: 40 }]}>{emoji}</Text>
      <Text style={styles.bigBtnLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#1A1A2E',
    padding: 20,
    paddingTop: 56,
    paddingBottom: 40,
    alignItems: 'center',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 420,
    justifyContent: 'space-between',
  },
  backBtn: { padding: 8 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  scoreBadge: {
    backgroundColor: '#16213E',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 50,
    borderWidth: 1,
    borderColor: '#FFD70066',
  },
  scoreBadgeText: { color: '#FFD700', fontSize: 13, fontWeight: '700' },
  modeRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16213E',
    borderRadius: 50,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 2,
    borderColor: '#2A2A4A',
  },
  modeChipActive: {
    borderColor: '#FFD700',
    backgroundColor: '#2A2A4A',
  },
  modeEmoji: { fontSize: 16 },
  modeName: { color: '#AAA', fontSize: 12, fontWeight: '700' },
  modeNameActive: { color: '#FFD700' },
  questionCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#16213E',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  questionHint: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  playBtn: {
    backgroundColor: '#3498DB',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 50,
  },
  playBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  streakText: {
    color: '#FF6B3D',
    fontSize: 14,
    fontWeight: '700',
  },
  answerRow: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  instrumentGrid: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
    maxWidth: 380,
  },
  bigBtn: {
    width: 140,
    height: 130,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  bigBtnCompact: {
    width: 100,
    height: 100,
  },
  bigBtnEmoji: { fontSize: 52 },
  bigBtnLabel: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  nextBtn: {
    backgroundColor: '#2A2A4A',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 50,
    marginTop: 6,
  },
  nextBtnPrimary: {
    backgroundColor: '#E94560',
  },
  nextBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  smallText: { color: '#888', fontSize: 12, fontStyle: 'italic' },
});
