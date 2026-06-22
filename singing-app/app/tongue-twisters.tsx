import { useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { Mascot } from '@/components/Mascot';
import { PointingHand } from '@/components/PointingHand';
import { TONGUE_TWISTERS, scoreTranscript, type TongueTwister } from '@/constants/tongueTwisters';

type Speed = 'slow' | 'normal' | 'fast';

const SPEED_RATE: Record<Speed, number> = { slow: 0.6, normal: 0.9, fast: 1.2 };
const SPEED_LABEL: Record<Speed, string> = { slow: '🐢', normal: '🐰', fast: '⚡' };
const PASS_THRESHOLD = 0.6;

export default function TongueTwistersScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const speech = useSpeechRecognition('ru-RU');
  const sfx = useSoundEffects();

  const [index, setIndex] = useState(0);
  const [speed, setSpeed] = useState<Speed>('normal');
  const [result, setResult] = useState<{ score: number; pass: boolean } | null>(null);
  const [passedIds, setPassedIds] = useState<Set<string>>(new Set());

  const greetedRef = useRef(false);
  // Защита от двойного зачёта: одна попытка = один результат, пока не нажмёт «Повтори».
  const scoredRef = useRef(false);

  const current: TongueTwister = TONGUE_TWISTERS[index];

  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          'Это скороговорки. Послушай меня и повтори! Можно сначала медленно, потом быстрее.',
          { rate: 0.95 },
        ),
      500,
    );
    return () => {
      clearTimeout(t);
      voice.stop();
      try {
        speech.stop();
      } catch {}
    };
  }, []);

  // Считаем результат по финальному транскрипту, когда речь остановилась.
  useEffect(() => {
    if (speech.isListening) return;
    if (!speech.transcript) return;
    if (scoredRef.current) return;
    scoredRef.current = true;
    const score = scoreTranscript(speech.transcript, current.keywords);
    const pass = score >= PASS_THRESHOLD;
    setResult({ score, pass });
    if (pass) {
      sfx.cheer();
      voice.speak('Здорово, у тебя получилось!', { rate: 0.95 });
      setPassedIds(prev => {
        const next = new Set(prev);
        next.add(current.id);
        return next;
      });
    } else {
      sfx.ding();
      voice.speak('Почти! Послушай ещё разок и попробуй снова.', { rate: 0.95 });
    }
  }, [speech.isListening, speech.transcript, current, sfx, voice]);

  // 3 успешные скороговорки → стикер.
  useEffect(() => {
    if (passedIds.size >= 3 && !profile.stickers.includes('articulation-3')) {
      update({
        stickers: [...profile.stickers, 'articulation-3'],
        totalStars: profile.totalStars + 5,
      });
    }
  }, [passedIds, profile.stickers, profile.totalStars, update]);

  const handleSay = () => {
    // speak() должен быть синхронно в onPress — это требование браузеров
    // для autoplay TTS. Никаких setTimeout вокруг.
    voice.speak(current.text, { rate: SPEED_RATE[speed] });
  };

  const handleRepeat = () => {
    setResult(null);
    scoredRef.current = false;
    speech.reset();
    voice.stop();
    speech.start();
  };

  const handleStop = () => {
    speech.stop();
  };

  const handleNext = () => {
    speech.stop();
    speech.reset();
    setResult(null);
    scoredRef.current = false;
    setIndex(i => (i + 1) % TONGUE_TWISTERS.length);
  };

  const handlePrev = () => {
    speech.stop();
    speech.reset();
    setResult(null);
    scoredRef.current = false;
    setIndex(i => (i - 1 + TONGUE_TWISTERS.length) % TONGUE_TWISTERS.length);
  };

  const exit = () => {
    voice.stop();
    speech.stop();
    router.back();
  };

  const allTwisters = useMemo(() => TONGUE_TWISTERS, []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={exit} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Скороговорки</Text>
        <View style={{ width: 36 }} />
      </View>

      <Mascot isSpeaking={voice.isSpeaking} size={64} emotion={result?.pass ? 'cheering' : 'idle'} />

      <View style={styles.progressRow}>
        {allTwisters.map((t, i) => (
          <View
            key={t.id}
            style={[
              styles.progressDot,
              i === index && styles.progressDotActive,
              passedIds.has(t.id) && styles.progressDotDone,
            ]}
          />
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardEmoji}>{current.emoji}</Text>
        <Text style={styles.cardText}>{current.text}</Text>
        <Text style={styles.cardMeta}>
          {index + 1} / {TONGUE_TWISTERS.length}
          {'  ·  '}
          {current.difficulty === 'easy' ? 'Легко' : current.difficulty === 'medium' ? 'Средне' : 'Сложно'}
        </Text>
      </View>

      <View style={styles.speedRow}>
        <Text style={styles.speedLabel}>Темп:</Text>
        {(Object.keys(SPEED_LABEL) as Speed[]).map(s => (
          <TouchableOpacity
            key={s}
            onPress={() => setSpeed(s)}
            style={[styles.speedBtn, speed === s && styles.speedBtnActive]}
          >
            <Text style={styles.speedEmoji}>{SPEED_LABEL[s]}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.mainBtnsRow}>
        <View style={styles.mainBtnWrap}>
          {!voice.isSpeaking && !speech.isListening && !result && (
            <PointingHand direction="right" size={26} />
          )}
          <TouchableOpacity style={[styles.bigBtn, styles.bigBtnListen]} onPress={handleSay}>
            <Text style={styles.bigBtnText}>🔊 Послушай</Text>
          </TouchableOpacity>
        </View>
        {!speech.isListening ? (
          <TouchableOpacity style={[styles.bigBtn, styles.bigBtnRepeat]} onPress={handleRepeat}>
            <Text style={styles.bigBtnText}>🎤 Повтори</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.bigBtn, styles.bigBtnStop]} onPress={handleStop}>
            <Text style={styles.bigBtnText}>■ Стоп</Text>
          </TouchableOpacity>
        )}
      </View>

      {speech.isListening && (
        <Text style={styles.listeningHint}>● Слушаю тебя...</Text>
      )}

      {(speech.transcript || speech.interim) && (
        <View style={styles.transcriptBox}>
          <Text style={styles.transcriptLabel}>Услышала:</Text>
          <Text style={styles.transcriptText}>
            {speech.transcript}
            {speech.interim ? (
              <Text style={styles.transcriptInterim}>
                {speech.transcript ? ' ' : ''}
                {speech.interim}
              </Text>
            ) : null}
          </Text>
        </View>
      )}

      {result && (
        <View style={[styles.resultCard, result.pass ? styles.resultPass : styles.resultClose]}>
          <Text style={styles.resultEmoji}>{result.pass ? '🌟' : '💪'}</Text>
          <Text style={styles.resultText}>
            {result.pass ? 'Молодец, чётко!' : 'Почти получилось!'}
          </Text>
          <Text style={styles.resultScore}>Слов поймала: {Math.round(result.score * 100)}%</Text>
        </View>
      )}

      {!speech.supported && (
        <Text style={styles.unsupportedText}>
          Распознавание речи работает в Chrome или Edge. Сейчас оно недоступно — но «Послушай» всё равно работает.
        </Text>
      )}

      {speech.error && <Text style={styles.errorText}>{speech.error}</Text>}

      <View style={styles.navRow}>
        <TouchableOpacity style={styles.navBtn} onPress={handlePrev}>
          <Text style={styles.navBtnText}>← Назад</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.navBtn} onPress={handleNext}>
          <Text style={styles.navBtnText}>Дальше →</Text>
        </TouchableOpacity>
      </View>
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
    alignItems: 'center',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 380,
    justifyContent: 'space-between',
  },
  backBtn: { padding: 8 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  progressRow: {
    flexDirection: 'row',
    gap: 6,
  },
  progressDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2A2A4A',
  },
  progressDotActive: {
    backgroundColor: '#FFD700',
    transform: [{ scale: 1.3 }],
  },
  progressDotDone: {
    backgroundColor: '#2ECC71',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 22,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  cardEmoji: { fontSize: 48 },
  cardText: {
    color: '#FFF',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 30,
  },
  cardMeta: {
    color: '#888',
    fontSize: 12,
  },
  speedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  speedLabel: {
    color: '#AAA',
    fontSize: 13,
    marginRight: 4,
  },
  speedBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#16213E',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#2A2A4A',
  },
  speedBtnActive: {
    borderColor: '#FFD700',
    backgroundColor: '#2A2A4A',
  },
  speedEmoji: { fontSize: 20 },
  mainBtnsRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  mainBtnWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bigBtn: {
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 50,
  },
  bigBtnListen: { backgroundColor: '#3498DB' },
  bigBtnRepeat: { backgroundColor: '#E94560' },
  bigBtnStop: { backgroundColor: '#B0344A' },
  bigBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  listeningHint: {
    color: '#E94560',
    fontSize: 13,
    fontWeight: '700',
  },
  transcriptBox: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#0F1A2E',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 4,
  },
  transcriptLabel: {
    color: '#888',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  transcriptText: {
    color: '#FFF',
    fontSize: 15,
    lineHeight: 22,
  },
  transcriptInterim: {
    color: '#888',
    fontStyle: 'italic',
  },
  resultCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
  },
  resultPass: {
    backgroundColor: '#1F6A3D',
    borderColor: '#2ECC7188',
  },
  resultClose: {
    backgroundColor: '#3A2F1F',
    borderColor: '#F1C40F88',
  },
  resultEmoji: { fontSize: 36 },
  resultText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  resultScore: { color: '#FFF', fontSize: 13, opacity: 0.85 },
  unsupportedText: {
    color: '#888',
    fontSize: 12,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  errorText: {
    color: '#E94560',
    fontSize: 12,
    textAlign: 'center',
  },
  navRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  navBtn: {
    backgroundColor: '#2A2A4A',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 50,
  },
  navBtnText: { color: '#FFF', fontSize: 13, fontWeight: '600' },
});
