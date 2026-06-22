import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { useStreak } from '@/hooks/useStreak';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { Mascot } from '@/components/Mascot';
import { PitchArrow } from '@/components/PitchArrow';
import { PitchBall } from '@/components/PitchBall';
import { PointingHand } from '@/components/PointingHand';
import { StoryIntro } from '@/components/StoryIntro';
import { getLevelDef } from '@/constants/levels';
import { randomPraiseFor } from '@/constants/mascots';
import { classifyPitch, pitchDelta, transposeToRange, type MatchLevel } from '@/utils/pitchMatch';
import { adaptNotes } from '@/utils/songAdaptation';

function starsFor(correct: number, total: number): number {
  const ratio = correct / total;
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.6) return 2;
  if (ratio > 0) return 1;
  return 0;
}

export default function LessonScreen() {
  const { profile, update } = useUserProfile();
  const { fromPosture } = useLocalSearchParams<{ fromPosture?: string }>();
  const voice = useMascotVoice();
  const sfx = useSoundEffects();
  const streak = useStreak();
  const voicePlayer = useVoicePlayer('choir_aahs');

  useEffect(() => {
    voicePlayer.preload();
  }, []);

  // Фаза 8.2: первые 10 заходов на урок — обязательный чек осанки.
  // Дальше — пропуск кнопкой «Я помню!» в самом чеке.
  // ?fromPosture=1 ставит posture-check после успешного прохождения —
  // без этого флага мы попадали в бесконечный цикл lesson → posture → lesson
  // (счётчик растёт, но всё ещё < 10 → редирект повторяется).
  useEffect(() => {
    if (fromPosture === '1') return;
    if (!profile.voiceHealth.postureEnabled) return;
    if (profile.voiceHealth.postureShownCount >= 10) return;
    router.replace('/posture-check?next=/lesson' as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const levelDef = getLevelDef(profile.level);
  const lesson = levelDef.lesson1;
  // Транспонируем ноты под диапазон ребёнка (если он прошёл тест голоса).
  // Сдвиг кратен октаве, поэтому названия нот остаются корректными.
  // Затем — адаптация (Фаза 2.3): по статистике hitsByMidi заменяем
  // регулярно промахиваемые ноты на удобных соседей.
  const { notes, adaptation } = useMemo(() => {
    const transposed = transposeToRange(lesson.notes, profile.vocalRange);
    const adapted = adaptNotes(transposed, profile.stats.hitsByMidi, profile.vocalRange);
    return { notes: adapted.notes, adaptation: adapted };
  }, [lesson.notes, profile.vocalRange, profile.stats.hitsByMidi]);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  // Мини-история перед уроком (Фаза 3.1) — показывается один раз, до первой
  // ноты. Блокирует greeting и автостарт ноты, пока пользователь не скипнет
  // интро или не дойдёт до последнего кадра.
  const [introDone, setIntroDone] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [completed, setCompleted] = useState<boolean[]>(() => new Array(notes.length).fill(false));
  const [progress, setProgress] = useState(0);
  const [finished, setFinished] = useState(false);
  const [pitchHint, setPitchHint] = useState<'idle' | 'up' | 'down' | 'match' | 'close'>('idle');
  const [matchLevel, setMatchLevel] = useState<MatchLevel>('idle');
  const [celebrateAnim] = useState(new Animated.Value(1));

  const holdStartRef = useRef<number | null>(null);
  const currentIndexRef = useRef(0);
  const finishedRef = useRef(false);
  const advancingRef = useRef(false);
  const offPitchSinceRef = useRef<number | null>(null);
  const lastHintSpokenAtRef = useRef(0);
  const greetedRef = useRef(false);
  const isPlayingRefRef = useRef(false);
  const [isPlayingRef, setIsPlayingRef] = useState(false);

  currentIndexRef.current = currentIndex;

  const celebrateNote = useCallback(() => {
    Animated.sequence([
      Animated.timing(celebrateAnim, { toValue: 1.3, duration: 200, useNativeDriver: true }),
      Animated.timing(celebrateAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
  }, [celebrateAnim]);

  const speakNote = useCallback(
    (label: string, isFirst: boolean) => {
      const text = isFirst ? `Спой ноту ${label}. Послушай, как звучит, и повтори.` : `Теперь — ${label}!`;
      voice.speak(text, { rate: 0.9 });
    },
    [voice],
  );

  const handlePitch = useCallback(
    (p: PitchData | null) => {
      if (finishedRef.current || advancingRef.current) return;
      if (isPlayingRefRef.current) return;
      const note = notes[currentIndexRef.current];
      if (!note) return;

      if (p === null) {
        setMatchLevel('idle');
        return;
      }

      const level = classifyPitch(p.midi, note.midi);
      setMatchLevel(level);

      if (level === 'hit') {
        if (holdStartRef.current === null) holdStartRef.current = Date.now();
        offPitchSinceRef.current = null;
        setPitchHint('match');
      } else if (level === 'close') {
        // «Почти» — не зачитываем прогресс, но и не ругаем, не подсказываем голосом.
        holdStartRef.current = null;
        offPitchSinceRef.current = null;
        setPitchHint('close');
      } else {
        holdStartRef.current = null;
        const delta = pitchDelta(p.midi, note.midi);
        setPitchHint(delta < 0 ? 'up' : 'down');
        if (offPitchSinceRef.current === null) offPitchSinceRef.current = Date.now();

        const offTime = Date.now() - offPitchSinceRef.current;
        const sinceHint = Date.now() - lastHintSpokenAtRef.current;
        if (offTime > 2000 && sinceHint > 4500) {
          lastHintSpokenAtRef.current = Date.now();
          voice.speak(delta < 0 ? 'Чуть выше!' : 'Чуть ниже!', { rate: 1, pitch: 1.3 });
        }
      }
    },
    [notes, voice],
  );

  const { isListening, pitch, start, stop } = useAudioPitch(handlePitch);

  useEffect(() => {
    if (!introDone) return;
    if (!voice.supported || greetedRef.current || !notes.length) return;
    greetedRef.current = true;
    // На iPhone Safari chain из нескольких speak() после setTimeout рвётся
    // (теряется user-gesture context — iOS обрывает речь на полуслове).
    // Поэтому приветствие + adaptation hint + первая нота — одна фраза,
    // один speak(), синхронно в эффекте сразу после введения.
    const namePart = profile.name ? `, ${profile.name}` : '';
    const adaptHint = adaptation.swaps.length > 0
      ? ' Сегодня — по-другому, так удобнее.'
      : '';
    const firstNote = notes[0].label;
    const fullIntro = `Привет${namePart}! Давай начнём первый урок.${adaptHint} Спой ноту ${firstNote}. Послушай, как звучит, и повтори.`;
    voice.speak(fullIntro, { rate: 0.9 });
  }, [voice.supported, introDone]);

  useEffect(() => {
    const id = setInterval(() => {
      if (finishedRef.current || advancingRef.current) return;
      if (holdStartRef.current !== null) {
        const elapsed = (Date.now() - holdStartRef.current) / 1000;
        const p = Math.min(elapsed / lesson.holdSeconds, 1);
        setProgress(p);

        if (p >= 1) {
          advancingRef.current = true;
          holdStartRef.current = null;
          const idx = currentIndexRef.current;
          setCompleted(prev => {
            const next = [...prev];
            next[idx] = true;
            return next;
          });
          celebrateNote();
          sfx.ding();
          voice.speak(randomPraiseFor(profile.mascotType));

          setTimeout(() => {
            const nextIdx = idx + 1;
            if (nextIdx >= notes.length) {
              finishedRef.current = true;
              setFinished(true);
              advancingRef.current = false;
            } else {
              setCurrentIndex(nextIdx);
              setProgress(0);
              advancingRef.current = false;
              setTimeout(() => speakNote(notes[nextIdx].label, false), 300);
            }
          }, 1100);
        }
      } else {
        setProgress(prev => (prev > 0 ? 0 : prev));
      }
    }, 50);

    return () => clearInterval(id);
  }, [lesson.holdSeconds, notes, celebrateNote, sfx, voice, speakNote]);

  const playReference = useCallback(() => {
    const note = notes[currentIndexRef.current];
    if (!note) return;
    isPlayingRefRef.current = true;
    setIsPlayingRef(true);
    holdStartRef.current = null;
    setProgress(0);
    setPitchHint('idle');
    voicePlayer.play(note.midi, 1.6);
    setTimeout(() => {
      isPlayingRefRef.current = false;
      setIsPlayingRef(false);
    }, 2100);
  }, [notes, voicePlayer]);

  const handleFinish = () => {
    const correct = completed.filter(Boolean).length;
    const stars = starsFor(correct, notes.length);
    const newStickers: string[] = [];
    if (!profile.lessonsCompleted.includes(lesson.id)) newStickers.push('first-lesson');
    if (stars === 3 && !profile.stickers.includes('all-stars')) newStickers.push('all-stars');

    const newStreak = streak.recordPractice();
    if (newStreak >= 3 && !profile.stickers.includes('streak-3')) newStickers.push('streak-3');
    if (newStreak >= 7 && !profile.stickers.includes('streak-7')) newStickers.push('streak-7');
    if (newStreak >= 30 && !profile.stickers.includes('streak-30')) newStickers.push('streak-30');

    const today = new Date();
    const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const minutes = Math.max(1, Math.round((notes.length * lesson.holdSeconds * 1.8) / 60));
    const nextStats = {
      ...profile.stats,
      notesAttempted: profile.stats.notesAttempted + notes.length,
      notesHit: profile.stats.notesHit + correct,
      minutesByDate: {
        ...profile.stats.minutesByDate,
        [dateKey]: (profile.stats.minutesByDate[dateKey] ?? 0) + minutes,
      },
      hitsByMidi: { ...profile.stats.hitsByMidi },
    };
    notes.forEach((n, i) => {
      const cur = nextStats.hitsByMidi[n.midi] ?? { hit: 0, miss: 0 };
      nextStats.hitsByMidi[n.midi] = completed[i]
        ? { hit: cur.hit + 1, miss: cur.miss }
        : { hit: cur.hit, miss: cur.miss + 1 };
    });

    const updates: Partial<typeof profile> = { stats: nextStats };
    if (!profile.lessonsCompleted.includes(lesson.id)) {
      updates.lessonsCompleted = [...profile.lessonsCompleted, lesson.id];
      updates.totalStars = profile.totalStars + stars;
    }
    if (newStickers.length) {
      updates.stickers = [...new Set([...profile.stickers, ...newStickers])];
    }
    update(updates);

    voice.stop();
    router.replace('/(tabs)');
  };

  if (finished) {
    const correct = completed.filter(Boolean).length;
    const stars = starsFor(correct, notes.length);
    return (
      <ResultScreen
        correct={correct}
        total={notes.length}
        stars={stars}
        name={profile.name}
        showCooldown={profile.voiceHealth.warmupEnabled}
        onDone={handleFinish}
      />
    );
  }

  const currentNote = notes[currentIndex];
  const progressPct = Math.round(progress * 100);

  const borderColor =
    pitchHint === 'match'
      ? '#2ECC71'
      : pitchHint === 'close'
        ? '#F1C40F'
        : pitchHint === 'up' || pitchHint === 'down'
          ? '#E74C3C'
          : currentNote.color;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <StoryIntro introId="lesson" onDone={() => setIntroDone(true)} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => { voice.stop(); router.back(); }} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{lesson.title}</Text>
        <TouchableOpacity
          style={styles.voiceToggle}
          onPress={() => update({ voiceEnabled: !profile.voiceEnabled })}
          accessibilityLabel={profile.voiceEnabled ? 'Выключить голос маскота' : 'Включить голос маскота'}
        >
          <Text style={styles.voiceToggleText}>{profile.voiceEnabled ? '🔔' : '🔕'}</Text>
          <Text style={styles.voiceToggleLabel}>{profile.voiceEnabled ? 'Голос вкл' : 'Голос выкл'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.mascotRow}>
        <Mascot isSpeaking={voice.isSpeaking} size={56} />
        <View style={styles.lessonMeta}>
          <Text style={styles.lessonDesc}>{lesson.description}</Text>
          <Text style={styles.progressCount}>
            {currentIndex + 1} / {notes.length}
          </Text>
        </View>
      </View>

      <View style={styles.noteRow}>
        {notes.map((n, i) => (
          <View
            key={i}
            style={[
              styles.noteDot,
              {
                backgroundColor: completed[i]
                  ? n.color
                  : i === currentIndex
                    ? n.color + '44'
                    : '#2A2A4A',
              },
              i === currentIndex && styles.noteDotCurrent,
            ]}
          >
            {completed[i] && <Text style={styles.noteDotCheck}>✓</Text>}
          </View>
        ))}
      </View>

      <Animated.View style={{ transform: [{ scale: celebrateAnim }], width: '100%', alignItems: 'center' }}>
        <PitchBall
          targetMidi={currentNote.midi}
          currentMidi={isPlayingRef ? null : pitch?.midi ?? null}
          matchLevel={isPlayingRef ? 'idle' : matchLevel}
          isListening={isListening && !isPlayingRef}
          targetLabel={currentNote.label}
          targetEmoji={currentNote.emoji}
          height={300}
        />
      </Animated.View>

      <PitchArrow direction={isListening ? pitchHint : 'idle'} />

      <View style={styles.progressBarOuter}>
        <View
          style={[
            styles.progressBarInner,
            { width: `${progressPct}%` as any, backgroundColor: borderColor },
          ]}
        />
      </View>
      <Text style={styles.progressLabel}>
        {isPlayingRef
          ? '🔊 Слушай ноту...'
          : progress > 0
            ? `Держи! ${progressPct}%`
            : isListening
              ? pitchHint === 'match'
                ? 'Точно!'
                : pitchHint === 'close'
                  ? 'Почти! Чуть точнее'
                  : pitchHint === 'up' || pitchHint === 'down'
                    ? 'Поправь высоту'
                    : 'Пой ноту 🎵'
              : 'Включи микрофон и пой'}
      </Text>

      <View style={styles.controls}>
        <TouchableOpacity style={styles.refButton} onPress={playReference}>
          <Text style={styles.refButtonText}>🔊 Послушать</Text>
        </TouchableOpacity>

        <View style={styles.micWrap}>
          {!isListening && <PointingHand direction="right" size={28} />}
          <TouchableOpacity
            style={[styles.micButton, isListening && styles.micButtonOn]}
            onPress={isListening ? stop : start}
          >
            <Text style={styles.micButtonText}>
              {isListening ? '🎙 Микрофон вкл' : '🎙 Включить'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {isListening && pitch && (
        <View style={styles.pitchInfo}>
          <Text style={styles.pitchInfoText}>
            Ты поёшь:{' '}
            <Text style={{ color: borderColor, fontWeight: '700' }}>
              {pitch.note}
              {pitch.octave}
            </Text>
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

function ResultScreen({
  correct,
  total,
  stars,
  name,
  showCooldown,
  onDone,
}: {
  correct: number;
  total: number;
  stars: number;
  name: string;
  showCooldown: boolean;
  onDone: () => void;
}) {
  const voice = useMascotVoice();
  const sfx = useSoundEffects();
  const scale = useRef(new Animated.Value(0)).current;
  const spokenRef = useRef(false);

  useEffect(() => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, bounciness: 14 }).start();
    if (!spokenRef.current) {
      spokenRef.current = true;
      sfx.fanfare();
      const phrase =
        stars === 3
          ? `${name ? name + ', ты' : 'Ты'} молодчина! Три звезды!`
          : stars >= 1
            ? `Хорошая работа${name ? ', ' + name : ''}! Продолжай заниматься.`
            : 'Не получилось — но это ничего! Попробуй ещё раз.';
      setTimeout(() => voice.speak(phrase, { rate: 0.95, pitch: 1.3 }), 400);
    }
    return () => voice.stop();
  }, []);

  const messages = [
    'Попробуй ещё раз!',
    'Начало положено! 🎵',
    'Хорошая работа! 👍',
    'Отлично! Ты молодец! 🌟',
  ];
  const msg = messages[Math.min(stars, 3)];

  return (
    <View style={styles.resultContainer}>
      <Animated.View style={[styles.resultCard, { transform: [{ scale }] }]}>
        <Mascot isSpeaking={voice.isSpeaking} emotion="cheering" size={80} />
        <Text style={styles.resultTitle}>Урок завершён!</Text>
        <Text style={styles.resultScore}>
          {correct} / {total} нот
        </Text>
        <View style={styles.starsRow}>
          {[1, 2, 3].map(i => (
            <Text key={i} style={[styles.star, { opacity: i <= stars ? 1 : 0.2 }]}>
              ⭐
            </Text>
          ))}
        </View>
        <Text style={styles.resultMsg}>{msg}</Text>
        {showCooldown && (
          <TouchableOpacity
            style={styles.cooldownButton}
            onPress={() => {
              voice.stop();
              router.replace('/warmup?mode=cooldown' as any);
            }}
          >
            <Text style={styles.cooldownButtonText}>🥱 Сделать заминку</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.doneButton} onPress={onDone}>
          <Text style={styles.doneButtonText}>На главную 🏠</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#1A1A2E',
    alignItems: 'center',
    padding: 20,
    paddingTop: 56,
    paddingBottom: 48,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 380,
  },
  backBtn: {
    padding: 8,
    marginRight: 8,
  },
  backText: {
    color: '#AAAAAA',
    fontSize: 22,
  },
  headerTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  voiceToggle: {
    padding: 6,
    alignItems: 'center',
  },
  voiceToggleText: {
    fontSize: 22,
  },
  voiceToggleLabel: {
    color: '#888',
    fontSize: 9,
    fontWeight: '600',
    marginTop: 1,
  },
  mascotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  lessonMeta: {
    flex: 1,
  },
  lessonDesc: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  progressCount: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
  },
  noteRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  noteDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteDotCurrent: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  noteDotCheck: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  noteCircle: {
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 5,
    backgroundColor: '#16213E',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  noteEmoji: {
    fontSize: 44,
  },
  noteLabel: {
    fontSize: 30,
    fontWeight: 'bold',
  },
  noteNameEn: {
    color: '#666',
    fontSize: 13,
  },
  progressBarOuter: {
    width: '100%',
    maxWidth: 360,
    height: 14,
    backgroundColor: '#16213E',
    borderRadius: 7,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  progressBarInner: {
    height: '100%',
    borderRadius: 7,
    minWidth: 4,
  },
  progressLabel: {
    color: '#AAAAAA',
    fontSize: 14,
    textAlign: 'center',
    minHeight: 20,
  },
  controls: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
  },
  refButton: {
    backgroundColor: '#16213E',
    borderWidth: 1,
    borderColor: '#2A2A4A',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 50,
  },
  refButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  micWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  micButton: {
    backgroundColor: '#444',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 50,
  },
  micButtonOn: {
    backgroundColor: '#E94560',
  },
  micButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  pitchInfo: {
    backgroundColor: '#16213E',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  pitchInfoText: {
    color: '#AAAAAA',
    fontSize: 14,
  },
  resultContainer: {
    flex: 1,
    backgroundColor: '#1A1A2E',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  resultCard: {
    backgroundColor: '#16213E',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    gap: 14,
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  resultTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: 'bold',
  },
  resultScore: {
    color: '#AAAAAA',
    fontSize: 18,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  star: {
    fontSize: 40,
  },
  resultMsg: {
    color: '#FFD700',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  doneButton: {
    backgroundColor: '#E94560',
    paddingHorizontal: 40,
    paddingVertical: 14,
    borderRadius: 50,
    marginTop: 8,
  },
  doneButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
  },
  cooldownButton: {
    backgroundColor: '#16213E',
    borderWidth: 1,
    borderColor: '#3498DB55',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 50,
    marginTop: 8,
  },
  cooldownButtonText: {
    color: '#3498DB',
    fontSize: 15,
    fontWeight: '700',
  },
});
