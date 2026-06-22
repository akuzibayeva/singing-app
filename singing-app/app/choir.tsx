import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useAudioPitch } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useRecorder } from '@/hooks/useRecorder';
import { useStudioRecordings } from '@/hooks/useStudioRecordings';
import { useUserProfile } from '@/hooks/useUserProfile';
import { getAvatar } from '@/constants/familyAvatars';
import { mixTracks } from '@/utils/mixAudio';

// Фаза 4.4 README — семейный хор. Каждый участник по очереди записывает
// свою партию (одинаковой длительности), затем все дорожки микшируются в
// одну запись через OfflineAudioContext.

const TRACK_DURATION_OPTIONS = [
  { label: '8 секунд', sec: 8 },
  { label: '15 секунд', sec: 15 },
  { label: '30 секунд', sec: 30 },
];

type Phase =
  | 'setup'
  | 'recording'
  | 'pause' // подготовка к следующему участнику
  | 'mixing'
  | 'result'
  | 'error';

interface Participant {
  id: string; // 'child' или member.id
  name: string;
  emoji: string;
}

export default function ChoirScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const studio = useStudioRecordings();

  const [durationSec, setDurationSec] = useState<number>(8);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [phase, setPhase] = useState<Phase>('setup');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [mixedUrl, setMixedUrl] = useState<string | null>(null);

  const tracksRef = useRef<Blob[]>([]);
  const audio = useAudioPitch();
  const recorder = useRecorder(audio.stream);
  const tickerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const handledRecIdRef = useRef<string | null>(null);

  // Кандидаты на участие — всегда сам ребёнок плюс члены семьи.
  const candidates: Participant[] = [
    { id: 'child', name: profile.name || 'Я', emoji: '🧒' },
    ...profile.familyMembers.map(m => ({
      id: m.id,
      name: m.name,
      emoji: getAvatar(m.avatarId)?.emoji ?? '🙂',
    })),
  ];

  const toggleParticipant = (p: Participant) => {
    setParticipants(prev =>
      prev.find(x => x.id === p.id)
        ? prev.filter(x => x.id !== p.id)
        : [...prev, p],
    );
  };

  // Запускаем запись текущего участника. Останавливаем по таймеру или
  // вручную через кнопку «Готово».
  const startTrack = useCallback(async () => {
    setError(null);
    setElapsedMs(0);
    if (!audio.isListening) {
      await audio.start();
    }
  }, [audio]);

  // Когда stream появился — стартуем recorder и таймер обратного отсчёта.
  useEffect(() => {
    if (phase !== 'recording') return;
    if (!audio.stream) return;
    if (recorder.isRecording) return;
    recorder.start();
    const startedAt = Date.now();
    tickerRef.current = setInterval(() => {
      const e = Date.now() - startedAt;
      setElapsedMs(e);
      if (e >= durationSec * 1000) {
        if (tickerRef.current) clearInterval(tickerRef.current);
        recorder.stop();
      }
    }, 100);
    return () => {
      if (tickerRef.current) clearInterval(tickerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, audio.stream]);

  // Когда recorder вернул новую запись — сохраняем blob и идём дальше.
  useEffect(() => {
    if (phase !== 'recording') return;
    const last = recorder.recordings[0];
    if (!last || last.id === handledRecIdRef.current) return;
    handledRecIdRef.current = last.id;
    if (tickerRef.current) clearInterval(tickerRef.current);
    (async () => {
      try {
        const blob = await fetch(last.url).then(r => r.blob());
        tracksRef.current.push(blob);
        const nextIdx = currentIdx + 1;
        if (nextIdx >= participants.length) {
          setPhase('mixing');
          try {
            const mixed = await mixTracks(tracksRef.current.map(b => ({ blob: b })));
            const url = URL.createObjectURL(mixed);
            setMixedUrl(url);
            const totalMs = participants.length * durationSec * 1000;
            await studio.add(mixed, totalMs, `Семейный хор · ${participants.length} голосов`);
            const newStickers: string[] = [];
            if (!profile.stickers.includes('family-choir')) newStickers.push('family-choir');
            update({
              coins: profile.coins + 5,
              stickers: newStickers.length
                ? [...new Set([...profile.stickers, ...newStickers])]
                : profile.stickers,
            });
            setPhase('result');
            voice.speak('Получился настоящий семейный хор! Послушайте!', {
              rate: 0.95,
              pitch: 1.2,
            });
          } catch {
            setError('Не получилось смикшировать дорожки. Попробуй ещё раз.');
            setPhase('error');
          }
        } else {
          setCurrentIdx(nextIdx);
          setPhase('pause');
        }
      } catch {
        setError('Не получилось сохранить дорожку. Попробуй ещё раз.');
        setPhase('error');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.recordings, phase]);

  // Уборка при размонтировании.
  useEffect(() => {
    return () => {
      if (tickerRef.current) clearInterval(tickerRef.current);
      audio.stop();
      voice.stop();
      if (mixedUrl) URL.revokeObjectURL(mixedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goToNextSinger = async () => {
    await startTrack();
    setPhase('recording');
  };

  const reset = () => {
    voice.stop();
    audio.stop();
    if (tickerRef.current) clearInterval(tickerRef.current);
    if (mixedUrl) URL.revokeObjectURL(mixedUrl);
    tracksRef.current = [];
    handledRecIdRef.current = null;
    setMixedUrl(null);
    setCurrentIdx(0);
    setElapsedMs(0);
    setParticipants([]);
    setError(null);
    setPhase('setup');
  };

  const stopNow = () => {
    if (tickerRef.current) clearInterval(tickerRef.current);
    if (recorder.isRecording) recorder.stop();
  };

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const togglePreview = () => {
    if (!mixedUrl) return;
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setPreviewing(false);
      audioRef.current.onpause = () => setPreviewing(false);
    }
    if (previewing) {
      audioRef.current.pause();
      setPreviewing(false);
    } else {
      audioRef.current.src = mixedUrl;
      audioRef.current.play().then(() => setPreviewing(true)).catch(() => setPreviewing(false));
    }
  };

  // ---- Render --------------------------------------------------------

  if (phase === 'setup') {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>← Назад</Text>
        </TouchableOpacity>
        <View style={styles.heroRow}>
          <Mascot isSpeaking={voice.isSpeaking} size={64} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Семейный хор 🎼</Text>
            <Text style={styles.sub}>
              Каждый запишет свою партию по очереди — а потом услышим вместе!
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Кто поёт?</Text>
        <View style={styles.memberGrid}>
          {candidates.map(c => {
            const picked = !!participants.find(p => p.id === c.id);
            return (
              <TouchableOpacity
                key={c.id}
                style={[styles.memberCard, picked && styles.memberCardActive]}
                onPress={() => toggleParticipant(c)}
              >
                <Text style={styles.memberEmoji}>{c.emoji}</Text>
                <Text style={styles.memberName}>{c.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {candidates.length === 1 && (
          <Text style={styles.hint}>
            Чтобы хор был интереснее — добавь родственников в разделе «Семья».
          </Text>
        )}

        <Text style={styles.sectionTitle}>Сколько секунд на партию?</Text>
        <View style={styles.durRow}>
          {TRACK_DURATION_OPTIONS.map(opt => (
            <TouchableOpacity
              key={opt.sec}
              style={[styles.durBtn, durationSec === opt.sec && styles.durBtnActive]}
              onPress={() => setDurationSec(opt.sec)}
            >
              <Text style={styles.durBtnText}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.bigBtn, participants.length < 2 && styles.bigBtnDisabled]}
          disabled={participants.length < 2}
          onPress={() => {
            setCurrentIdx(0);
            tracksRef.current = [];
            handledRecIdRef.current = null;
            setPhase('pause');
          }}
        >
          <Text style={styles.bigBtnText}>
            {participants.length < 2
              ? 'Нужно минимум 2 участника'
              : `Начать! ${participants.length} голосов 🎤`}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  if (phase === 'pause') {
    const p = participants[currentIdx];
    return (
      <View style={styles.fullCenter}>
        <Mascot size={120} emotion="happy" />
        <Text style={styles.bigCallout}>{p.emoji} {p.name}</Text>
        <Text style={styles.sub}>
          Запиши свою партию — {durationSec} секунд.
        </Text>
        <Text style={styles.hint}>
          {currentIdx + 1} из {participants.length}
        </Text>
        <TouchableOpacity style={styles.bigBtn} onPress={goToNextSinger}>
          <Text style={styles.bigBtnText}>🎤 Записать</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (phase === 'recording') {
    const p = participants[currentIdx];
    const left = Math.max(0, durationSec - elapsedMs / 1000);
    return (
      <View style={styles.fullCenter}>
        <Mascot size={120} emotion="singing" />
        <Text style={styles.bigCallout}>{p.emoji} {p.name} поёт</Text>
        <Text style={styles.countdown}>{left.toFixed(1)}с</Text>
        <TouchableOpacity style={[styles.bigBtn, { backgroundColor: '#3A3A55' }]} onPress={stopNow}>
          <Text style={styles.bigBtnText}>⏹ Готово</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (phase === 'mixing') {
    return (
      <View style={styles.fullCenter}>
        <Mascot size={120} emotion="idle" />
        <Text style={styles.bigCallout}>Микшируем хор...</Text>
        <Text style={styles.sub}>Это займёт пару секунд</Text>
      </View>
    );
  }

  if (phase === 'error') {
    return (
      <View style={styles.fullCenter}>
        <Mascot size={120} emotion="sad" />
        <Text style={styles.bigCallout}>Ой-ёй</Text>
        <Text style={styles.sub}>{error}</Text>
        <TouchableOpacity style={styles.bigBtn} onPress={reset}>
          <Text style={styles.bigBtnText}>Попробовать снова</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // result
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.heroRow}>
        <Mascot isSpeaking={voice.isSpeaking} size={80} emotion="cheering" />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Хор готов! 🎉</Text>
          <Text style={styles.sub}>Запись сохранена в «Студии»</Text>
        </View>
      </View>

      <View style={styles.choirCard}>
        <Text style={styles.choirEmojis}>{participants.map(p => p.emoji).join(' ')}</Text>
        <TouchableOpacity
          style={[styles.bigBtn, previewing && { backgroundColor: '#27AE60' }]}
          onPress={togglePreview}
        >
          <Text style={styles.bigBtnText}>
            {previewing ? '⏸ Пауза' : '▶ Послушать хор'}
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={[styles.bigBtn, { backgroundColor: '#3A3A55' }]} onPress={reset}>
        <Text style={styles.bigBtnText}>Ещё один хор</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.bigBtn, { backgroundColor: '#3A3A55' }]}
        onPress={() => router.back()}
      >
        <Text style={styles.bigBtnText}>Готово</Text>
      </TouchableOpacity>
    </ScrollView>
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
    gap: 14,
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
  sub: { color: '#B0B0C8', fontSize: 14, marginTop: 4, textAlign: 'center' },
  sectionTitle: { color: '#FFF', fontSize: 16, fontWeight: '700', marginTop: 18, marginBottom: 10 },
  memberGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  memberCard: {
    width: 90,
    paddingVertical: 12,
    backgroundColor: '#2C2C42',
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#3A3A55',
  },
  memberCardActive: { borderColor: '#FFD700' },
  memberEmoji: { fontSize: 36 },
  memberName: { color: '#FFF', fontSize: 13, fontWeight: '700', marginTop: 4 },
  hint: { color: '#888', fontSize: 12, marginTop: 6, textAlign: 'center' },
  durRow: { flexDirection: 'row', gap: 8 },
  durBtn: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: '#2C2C42',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#3A3A55',
    alignItems: 'center',
  },
  durBtnActive: { borderColor: '#FFD700' },
  durBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  bigBtn: {
    backgroundColor: '#E94560',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 22,
  },
  bigBtnDisabled: { opacity: 0.4 },
  bigBtnText: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  bigCallout: { color: '#FFD700', fontSize: 26, fontWeight: '900', textAlign: 'center' },
  countdown: { color: '#FFEC8B', fontSize: 64, fontWeight: '900', marginTop: 8 },
  choirCard: {
    backgroundColor: '#2C2C42',
    padding: 18,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#FFD70044',
  },
  choirEmojis: { fontSize: 44 },
});
