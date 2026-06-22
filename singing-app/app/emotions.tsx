import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useAudioPitch } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useRecorder, type Recording } from '@/hooks/useRecorder';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { useUserProfile } from '@/hooks/useUserProfile';

// Фаза 1.6 README — пение с эмоцией. Маскот показывает фразу в каждой
// из 4 эмоций, ребёнок повторяет, в финале — карусель прослушивания
// всех 4 записей подряд, чтобы услышать разницу.

type EmotionId = 'happy' | 'sad' | 'surprised' | 'mystery';

interface EmotionDef {
  id: EmotionId;
  emoji: string;
  label: string;
  hint: string;
  // Параметры TTS, имитирующие эмоцию.
  rate: number;
  pitch: number;
  // Реакция маскота после записи.
  praise: string;
}

const PHRASE = 'У меня хорошее настроение!';
const RECORD_MS = 5000;

const EMOTIONS: EmotionDef[] = [
  {
    id: 'happy',
    emoji: '😊',
    label: 'Весело',
    hint: 'Громко и быстро — как на празднике',
    rate: 1.15,
    pitch: 1.5,
    praise: 'Так радостно получилось!',
  },
  {
    id: 'sad',
    emoji: '😢',
    label: 'Грустно',
    hint: 'Тихо и медленно — как будто скучаешь',
    rate: 0.75,
    pitch: 0.7,
    praise: 'Даже я чуть не заплакал!',
  },
  {
    id: 'surprised',
    emoji: '😮',
    label: 'Удивлённо',
    hint: 'Высоко, как будто увидела что-то!',
    rate: 1.0,
    pitch: 1.7,
    praise: 'Ого! Получилось!',
  },
  {
    id: 'mystery',
    emoji: '🤫',
    label: 'Таинственно',
    hint: 'Тихо и медленно — как будто секрет',
    rate: 0.85,
    pitch: 0.85,
    praise: 'Какая тайна — никому не расскажу!',
  },
];

type Phase = 'idle' | 'demo' | 'recording' | 'done' | 'listenAll';

export default function EmotionsScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const [stepIdx, setStepIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [recordProgress, setRecordProgress] = useState(0);
  const [takes, setTakes] = useState<Record<EmotionId, Recording | null>>({
    happy: null,
    sad: null,
    surprised: null,
    mystery: null,
  });
  const [playingId, setPlayingId] = useState<EmotionId | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const greetedRef = useRef(false);

  // Pitch здесь нужен только ради stream — pitch-данные мы не используем.
  // Заодно автоматически дёргается trackVoiceStart/Stop из useVoiceHealth.
  const audioPitch = useAudioPitch();
  // Распознавание речи — параллельно с записью. Если ребёнок сказал что-то
  // похожее на PHRASE — можно автоматически остановить запись пораньше.
  const speech = useSpeechRecognition('ru-RU');
  const recorder = useRecorder(audioPitch.stream, {
    onRecorded: (rec) => {
      const id = EMOTIONS[stepIdx].id;
      setTakes(prev => {
        // Если уже была запись для этой эмоции — освобождаем старый url.
        const old = prev[id];
        if (old) URL.revokeObjectURL(old.url);
        return { ...prev, [id]: rec };
      });
      const nextIdx = stepIdx + 1;
      if (nextIdx >= EMOTIONS.length) {
        setPhase('listenAll');
        setTimeout(
          () => voice.speak('Слышишь, как по-разному звучит! Послушаем?', { rate: 0.95 }),
          400,
        );
      } else {
        setPhase('done');
        setTimeout(
          () => voice.speak(EMOTIONS[stepIdx].praise, { rate: 0.95, pitch: 1.2 }),
          200,
        );
      }
    },
  });

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          `Скажем фразу "${PHRASE}" по-разному. Слушай меня, потом повтори.`,
          { rate: 0.95 },
        ),
      500,
    );
    return () => clearTimeout(t);
    // Deps пустые: `voice` нестабилен, перезапуск перебивал бы speak.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Все объекты URL чистим при размонтировании, чтобы не утекли.
  useEffect(() => {
    return () => {
      Object.values(takes).forEach(t => t && URL.revokeObjectURL(t.url));
      audioElRef.current?.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = EMOTIONS[stepIdx];

  const playDemo = useCallback(() => {
    setPhase('demo');
    voice.speak(PHRASE, { rate: current.rate, pitch: current.pitch });
    // Возврат в idle через рассчитанную длительность, чтобы кнопка записи разблокировалась.
    setTimeout(() => setPhase('idle'), Math.max(2200, 3000 / current.rate));
  }, [current, voice]);

  // Авто-произношение фразы при смене эмоции — ребёнок сразу слышит, как
  // звучит «У меня хорошее настроение!» в этой эмоции, без нажатия кнопки.
  // Раньше маскот молчал до явного тапа на «🔊 Маскот покажет» — было неясно.
  useEffect(() => {
    if (phase === 'recording' || phase === 'listenAll') return;
    const t = setTimeout(() => {
      voice.speak(PHRASE, { rate: current.rate, pitch: current.pitch });
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIdx]);

  const beginRecord = useCallback(async () => {
    voice.stop();
    if (!audioPitch.isListening) await audioPitch.start();
    // Мик нужен внутри recorder.start через stream — ждём 1 тик, чтобы stream появился.
    setTimeout(() => {
      recorder.start();
      // Параллельно — speech recognition (на тот же микрофон). Если ребёнок
      // быстро договорил — увидим в transcript и сможем остановиться раньше.
      if (speech.supported) {
        speech.reset();
        try {
          speech.start();
        } catch {}
      }
      setPhase('recording');
      setRecordProgress(0);
    }, 300);
  }, [audioPitch, recorder, voice, speech]);

  // Прогресс и автостоп записи.
  useEffect(() => {
    if (phase !== 'recording') return;
    const startedAt = Date.now();
    const id = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setRecordProgress(Math.min(1, elapsed / RECORD_MS));
      if (elapsed >= RECORD_MS) {
        clearInterval(id);
        finishRecording();
      }
    }, 80);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Если речь распознана и содержит «настроение» (ключевое слово фразы) —
  // дослушиваем 1 секунду и автоматически останавливаемся. Это решает
  // проблему «я уже сказала, а маскот не хвалит».
  useEffect(() => {
    if (phase !== 'recording') return;
    const combined = `${speech.transcript} ${speech.interim}`.toLowerCase();
    if (combined.includes('настроение') || combined.includes('хорош')) {
      const t = setTimeout(() => finishRecording(), 1000);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.transcript, speech.interim, phase]);

  // Универсальный «стоп записи». Если recorder не запустился (нет микрофона) —
  // вручную переходим в done, иначе кнопка «Готово» делает ничего.
  const finishRecording = useCallback(() => {
    if (speech.isListening) speech.stop();
    if (recorder.isRecording) {
      recorder.stop();
      // onRecorded callback переведёт фазу в done/listenAll.
    } else {
      // Recorder не запустился (вероятно, нет доступа к мик). Идём дальше,
      // чтобы UI не повис.
      setPhase('done');
      setTimeout(
        () => voice.speak(EMOTIONS[stepIdx].praise, { rate: 0.95, pitch: 1.2 }),
        200,
      );
    }
  }, [recorder, speech, stepIdx, voice]);

  const goNext = () => {
    voice.stop();
    setStepIdx(stepIdx + 1);
    setPhase('idle');
  };

  const playTake = (id: EmotionId) => {
    const rec = takes[id];
    if (!rec) return;
    if (!audioElRef.current) {
      audioElRef.current = new Audio();
      audioElRef.current.onended = () => setPlayingId(null);
      audioElRef.current.onpause = () => setPlayingId(null);
    }
    if (audioElRef.current.src !== rec.url) audioElRef.current.src = rec.url;
    audioElRef.current.play().then(() => setPlayingId(id)).catch(() => setPlayingId(null));
  };

  const playAllSequentially = async () => {
    voice.stop();
    for (const e of EMOTIONS) {
      const rec = takes[e.id];
      if (!rec) continue;
      // Маленькая «подпись» перед каждым проигрыванием.
      voice.speak(e.label, { rate: 1.05, pitch: 1.2 });
      await new Promise(r => setTimeout(r, 900));
      await new Promise<void>((resolve) => {
        if (!audioElRef.current) {
          audioElRef.current = new Audio();
        }
        const el = audioElRef.current;
        el.onended = () => {
          setPlayingId(null);
          resolve();
        };
        el.onpause = () => resolve();
        el.src = rec.url;
        setPlayingId(e.id);
        el.play().catch(() => resolve());
      });
    }
    voice.speak('Слышишь, как по-разному звучит!', { rate: 0.95 });
  };

  const finish = () => {
    voice.stop();
    if (speech.isListening) speech.stop();
    audioPitch.stop();
    audioElRef.current?.pause();
    const newStickers: string[] = [];
    const allRecorded = EMOTIONS.every(e => takes[e.id]);
    if (allRecorded && !profile.stickers.includes('emotions-first')) {
      newStickers.push('emotions-first');
    }
    if (newStickers.length) {
      update({ stickers: [...new Set([...profile.stickers, ...newStickers])] });
    }
    router.replace('/(tabs)' as any);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            voice.stop();
            audioPitch.stop();
            router.back();
          }}
          style={styles.backBtn}
        >
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Эмоции</Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.progressRow}>
        {EMOTIONS.map((e, i) => (
          <View
            key={e.id}
            style={[
              styles.progressDot,
              i === stepIdx && phase !== 'listenAll' && styles.progressDotCurrent,
              takes[e.id] && styles.progressDotDone,
            ]}
          >
            <Text style={styles.progressDotEmoji}>{e.emoji}</Text>
          </View>
        ))}
      </View>

      <View style={styles.phraseCard}>
        <Text style={styles.phraseLabel}>Фраза</Text>
        <Text style={styles.phraseText}>«{PHRASE}»</Text>
      </View>

      {phase !== 'listenAll' ? (
        <>
          <View style={styles.mascotRow}>
            <Mascot
              isSpeaking={voice.isSpeaking}
              emotion={
                current.id === 'sad'
                  ? 'sad'
                  : current.id === 'happy' || current.id === 'surprised'
                    ? 'cheering'
                    : 'happy'
              }
              size={84}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.emotionTitle}>
                {current.emoji} {current.label}
              </Text>
              <Text style={styles.emotionHint}>{current.hint}</Text>
            </View>
          </View>

          {phase === 'recording' && (
            <View style={styles.recordCard}>
              <Text style={styles.recordTitle}>🎤 Говори сейчас!</Text>
              {/* Видимая обратная связь распознавания речи — ребёнок видит,
                  что приложение его «слышит». Если SR не поддерживается —
                  блок скрыт, остаётся только запись + автостоп через 5с. */}
              {speech.supported && (
                <View style={styles.transcriptBox}>
                  <Text style={styles.transcriptLabel}>
                    {speech.isListening ? '👂 Слышу:' : '🤐 Жду речь...'}
                  </Text>
                  <Text style={styles.transcriptText}>
                    {speech.transcript || speech.interim || '...'}
                  </Text>
                </View>
              )}
              <View style={styles.progressBarOuter}>
                <View
                  style={[
                    styles.progressBarInner,
                    { width: `${Math.round(recordProgress * 100)}%` as any },
                  ]}
                />
              </View>
              <TouchableOpacity
                style={styles.stopBtn}
                onPress={finishRecording}
              >
                <Text style={styles.stopBtnText}>Готово</Text>
              </TouchableOpacity>
            </View>
          )}

          {phase === 'done' && takes[current.id] && (
            <View style={styles.doneCard}>
              <Text style={styles.doneTitle}>Записано! ✓</Text>
              <View style={styles.doneRow}>
                <TouchableOpacity
                  style={[styles.btn, styles.btnSecondary]}
                  onPress={() => playTake(current.id)}
                >
                  <Text style={styles.btnText}>
                    {playingId === current.id ? '⏸ Стоп' : '▶ Послушать'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, styles.btnSecondary]}
                  onPress={() => {
                    setPhase('idle');
                  }}
                >
                  <Text style={styles.btnText}>↻ Перезаписать</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btn} onPress={goNext}>
                  <Text style={styles.btnText}>Дальше →</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {(phase === 'idle' || phase === 'demo') && (
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.btn, styles.btnSecondary]}
                onPress={playDemo}
                disabled={phase === 'demo'}
              >
                <Text style={styles.btnText}>
                  {phase === 'demo' ? '🔊 Слушай...' : '🔊 Маскот покажет'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btn} onPress={beginRecord}>
                <Text style={styles.btnText}>🎙 Моя очередь</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      ) : (
        <View style={styles.listenAllCard}>
          <Text style={styles.listenAllTitle}>Послушай все 4!</Text>
          <Text style={styles.listenAllHint}>
            Одна фраза — а звучит по-разному 🎭
          </Text>
          {EMOTIONS.map(e => (
            <TouchableOpacity
              key={e.id}
              style={[
                styles.takeRow,
                playingId === e.id && styles.takeRowActive,
              ]}
              onPress={() => playTake(e.id)}
              disabled={!takes[e.id]}
            >
              <Text style={styles.takeEmoji}>{e.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.takeLabel}>{e.label}</Text>
                <Text style={styles.takeHint}>
                  {takes[e.id]
                    ? `${(takes[e.id]!.durationMs / 1000).toFixed(1)} с`
                    : 'нет записи'}
                </Text>
              </View>
              <Text style={styles.takePlay}>
                {playingId === e.id ? '⏸' : '▶'}
              </Text>
            </TouchableOpacity>
          ))}
          <View style={styles.doneRow}>
            <TouchableOpacity
              style={[styles.btn, styles.btnSecondary]}
              onPress={playAllSequentially}
            >
              <Text style={styles.btnText}>🎬 Все по очереди</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btn} onPress={finish}>
              <Text style={styles.btnText}>🏠 На главную</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#1A1A2E',
    padding: 20,
    paddingTop: 56,
    paddingBottom: 40,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: { padding: 8, width: 40 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: {
    flex: 1,
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 4,
  },
  progressDot: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#16213E',
    borderWidth: 2,
    borderColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressDotCurrent: { borderColor: '#FFD700', backgroundColor: '#3A2F0A' },
  progressDotDone: { borderColor: '#2ECC71', backgroundColor: '#1F3A2A' },
  progressDotEmoji: { fontSize: 22 },
  phraseCard: {
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FFD70044',
    alignItems: 'center',
    gap: 4,
  },
  phraseLabel: {
    color: '#888',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  phraseText: { color: '#FFD700', fontSize: 18, fontWeight: '800', textAlign: 'center' },
  mascotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  emotionTitle: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  emotionHint: { color: '#AAA', fontSize: 13, fontWeight: '600', marginTop: 2 },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
  },
  btn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingHorizontal: 18,
    paddingVertical: 12,
    minWidth: 130,
    alignItems: 'center',
  },
  btnSecondary: {
    backgroundColor: '#16213E',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  btnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  recordCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E9456066',
  },
  recordTitle: { color: '#E94560', fontSize: 18, fontWeight: '800' },
  transcriptBox: {
    width: '100%',
    backgroundColor: '#0F1A2E',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2ECC7155',
  },
  transcriptLabel: { color: '#2ECC71', fontSize: 12, fontWeight: '700' },
  transcriptText: { color: '#FFF', fontSize: 15, marginTop: 4, lineHeight: 22 },
  progressBarOuter: {
    width: '100%',
    height: 14,
    borderRadius: 7,
    backgroundColor: '#0F1A2E',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  progressBarInner: {
    height: '100%',
    backgroundColor: '#E94560',
    minWidth: 4,
  },
  stopBtn: {
    backgroundColor: '#2ECC71',
    borderRadius: 50,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  stopBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  doneCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 16,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#2ECC7166',
  },
  doneTitle: { color: '#2ECC71', fontSize: 18, fontWeight: '800' },
  doneRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  listenAllCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  listenAllTitle: { color: '#FFD700', fontSize: 20, fontWeight: '800', textAlign: 'center' },
  listenAllHint: { color: '#AAA', fontSize: 13, textAlign: 'center', marginBottom: 6 },
  takeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#0F1A2E',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  takeRowActive: { borderColor: '#FFD70088', backgroundColor: '#3A2F0A' },
  takeEmoji: { fontSize: 28 },
  takeLabel: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  takeHint: { color: '#888', fontSize: 11, marginTop: 2 },
  takePlay: { color: '#FFD700', fontSize: 22 },
});
