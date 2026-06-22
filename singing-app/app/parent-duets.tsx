import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useRecorder } from '@/hooks/useRecorder';
import { useAudioPitch } from '@/hooks/useAudioPitch';
import { useParentDuets, type ParentDuet } from '@/hooks/useParentDuets';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { Mascot } from '@/components/Mascot';
import { PitchBall } from '@/components/PitchBall';
import { PointingHand } from '@/components/PointingHand';

const PARENT_PRESETS = ['Мама', 'Папа', 'Тётя', 'Бабушка'];

export default function ParentDuetsScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  // ?mode=record доступен только из родительского раздела. Без флага запись
  // скрыта — у ребёнка остаётся только «послушай и спой со мной».
  const isParentMode = params.mode === 'record';
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const sfx = useSoundEffects();
  const duets = useParentDuets();

  const [parentName, setParentName] = useState<string>(PARENT_PRESETS[0]);
  const [songTitle, setSongTitle] = useState<string>('');

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [recordingSec, setRecordingSec] = useState(0);

  const recorder = useRecorder(stream, {
    onRecorded: async (rec, blob) => {
      const title = songTitle.trim() || 'Песня';
      await duets.add(blob, rec.durationMs, parentName, title);
      setSongTitle('');
    },
  });

  // Для ребёнковой части — слушаем pitch чтобы PitchBall «жил».
  const pitch = useAudioPitch();

  // Текущий проигрываемый дуэт для ребёнка.
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const greetedRef = useRef(false);
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(() => {
      if (isParentMode) {
        voice.speak(
          'Запишите свою партию: спойте куплет или фразу, ребёнок будет петь с вашей записью.',
          { rate: 0.95 },
        );
      } else if (duets.entries.length === 0) {
        voice.speak(
          `Здесь будут песни от мамы или папы. Попроси их записать что-нибудь!`,
          { rate: 0.95 },
        );
      } else {
        voice.speak(
          `Выбери партию и спой со взрослыми, ${profile.name || 'друг'}!`,
          { rate: 0.95 },
        );
      }
    }, 400);
    return () => {
      clearTimeout(t);
      voice.stop();
      audioRef.current?.pause();
      pitch.stop();
      stream?.getTracks().forEach(tr => tr.stop());
    };
  }, []);

  // Таймер записи.
  useEffect(() => {
    if (!recorder.isRecording) {
      setRecordingSec(0);
      return;
    }
    const started = performance.now();
    const id = setInterval(() => {
      setRecordingSec((performance.now() - started) / 1000);
    }, 200);
    return () => clearInterval(id);
  }, [recorder.isRecording]);

  const requestMic = useCallback(async () => {
    if (stream) return stream;
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
      });
      setStream(s);
      setMicError(null);
      return s;
    } catch {
      setMicError('Нет доступа к микрофону. Разреши доступ в браузере.');
      return null;
    }
  }, [stream]);

  const handleStartRecord = useCallback(async () => {
    if (!stream) {
      const ok = await requestMic();
      if (!ok) return;
      setTimeout(() => recorder.start(), 50);
      return;
    }
    recorder.start();
  }, [recorder, requestMic, stream]);

  const playWithKid = useCallback(
    async (entry: ParentDuet) => {
      // Останавливаем прошлый плеер.
      audioRef.current?.pause();
      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.onended = () => {
          setPlayingId(null);
          pitch.stop();
          sfx.cheer();
          voice.speak('Получилось! Ты спела вместе с родителем!', { rate: 0.95 });
          if (!profile.stickers.includes('duet-parent')) {
            update({
              stickers: [...profile.stickers, 'duet-parent'],
              totalStars: profile.totalStars + 5,
            });
          }
        };
        audioRef.current.onpause = () => {
          // Не сбрасываем playingId на pause-by-stop, мы сделаем это явно.
        };
      }
      if (audioRef.current.src !== entry.dataUrl) {
        audioRef.current.src = entry.dataUrl;
      }
      // Включаем микрофон для ребёнка, чтобы PitchBall дышал.
      if (!pitch.isListening) await pitch.start();
      try {
        await audioRef.current.play();
        setPlayingId(entry.id);
      } catch {
        // autoplay заблокирован — нужен user gesture; play() здесь уже onPress.
      }
    },
    [pitch, profile.stickers, profile.totalStars, sfx, update, voice],
  );

  const stopPlayback = useCallback(() => {
    audioRef.current?.pause();
    if (audioRef.current) audioRef.current.currentTime = 0;
    setPlayingId(null);
    pitch.stop();
  }, [pitch]);

  const handleRemove = useCallback(
    (entry: ParentDuet) => {
      if (typeof window !== 'undefined') {
        const ok = window.confirm?.(`Удалить «${entry.songTitle}» от ${entry.parentName}?`);
        if (!ok) return;
      }
      if (playingId === entry.id) stopPlayback();
      duets.remove(entry.id);
    },
    [duets, playingId, stopPlayback],
  );

  const exit = () => {
    voice.stop();
    audioRef.current?.pause();
    pitch.stop();
    if (recorder.isRecording) recorder.stop();
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={exit} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Дуэты с родителем</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.hero}>
        <Mascot isSpeaking={voice.isSpeaking} size={56} />
        <Text style={styles.heroText}>
          {isParentMode
            ? 'Запишите свою партию — ребёнок будет петь с вами!'
            : 'Послушай партию от родителя и спой следом!'}
        </Text>
      </View>

      {isParentMode && (
        <View style={styles.recordPanel}>
          <Text style={styles.panelTitle}>🎙 Запись родителя</Text>

          <Text style={styles.fieldLabel}>Кто записывает:</Text>
          <View style={styles.presetRow}>
            {PARENT_PRESETS.map(p => (
              <TouchableOpacity
                key={p}
                style={[styles.presetChip, parentName === p && styles.presetChipActive]}
                onPress={() => setParentName(p)}
              >
                <Text
                  style={[styles.presetText, parentName === p && styles.presetTextActive]}
                >
                  {p}
                </Text>
              </TouchableOpacity>
            ))}
            <TextInput
              style={styles.parentNameInput}
              value={PARENT_PRESETS.includes(parentName) ? '' : parentName}
              onChangeText={setParentName}
              placeholder="Другое…"
              placeholderTextColor="#666"
              maxLength={16}
            />
          </View>

          <Text style={styles.fieldLabel}>Песня или фраза:</Text>
          <TextInput
            style={styles.titleInput}
            value={songTitle}
            onChangeText={setSongTitle}
            placeholder='Например, "Колыбельная"'
            placeholderTextColor="#666"
            maxLength={40}
          />

          {!recorder.isRecording ? (
            <View style={styles.recordBtnWrap}>
              {duets.entries.length === 0 && !micError && (
                <PointingHand direction="right" size={28} />
              )}
              <TouchableOpacity style={styles.recordBtn} onPress={handleStartRecord}>
                <Text style={styles.recordBtnText}>● Запись</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.recordingState}>
              <Text style={styles.recordingTimer}>● {recordingSec.toFixed(1)} сек</Text>
              <TouchableOpacity style={styles.stopBtn} onPress={recorder.stop}>
                <Text style={styles.recordBtnText}>■ Стоп</Text>
              </TouchableOpacity>
            </View>
          )}
          {micError && <Text style={styles.errorText}>{micError}</Text>}
          {recorder.error && <Text style={styles.errorText}>{recorder.error}</Text>}
          <Text style={styles.hint}>
            Подсказка: спойте 10–20 секунд, оставьте паузу для ребёнка между фразами.
          </Text>
        </View>
      )}

      {playingId && (
        <View style={styles.singingPanel}>
          <Text style={styles.singingTitle}>Спой сейчас! 🎤</Text>
          <PitchBall
            targetMidi={67}
            currentMidi={pitch.pitch?.midi ?? null}
            matchLevel="idle"
            isListening={pitch.isListening}
            height={180}
            rangeMin={48}
            rangeMax={84}
            targetLabel="Подпевай"
            targetEmoji="👨‍👧"
          />
          <TouchableOpacity style={[styles.bigBtn, styles.bigBtnStop]} onPress={stopPlayback}>
            <Text style={styles.bigBtnText}>■ Остановить</Text>
          </TouchableOpacity>
        </View>
      )}

      <Text style={styles.libraryTitle}>
        Партии — {duets.entries.length}{duets.entries.length >= duets.max ? ` (лимит ${duets.max})` : ''}
      </Text>

      {duets.entries.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyEmoji}>👨‍👧</Text>
          <Text style={styles.emptyHint}>
            {isParentMode
              ? 'Нажмите «Запись» и спойте куплет.'
              : 'Попроси маму или папу записать партию в родительском разделе!'}
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {duets.entries.map(entry => {
            const isPlaying = playingId === entry.id;
            const seconds = Math.round(entry.durationMs / 1000);
            return (
              <View key={entry.id} style={styles.row}>
                <View style={styles.rowHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>
                      {entry.parentName}: «{entry.songTitle}»
                    </Text>
                    <Text style={styles.rowMeta}>
                      {new Date(entry.createdAt).toLocaleDateString('ru-RU')} · {seconds} сек
                    </Text>
                  </View>
                  {isParentMode && (
                    <TouchableOpacity style={styles.iconBtn} onPress={() => handleRemove(entry)}>
                      <Text style={[styles.iconBtnText, { color: '#E94560' }]}>✕</Text>
                    </TouchableOpacity>
                  )}
                </View>
                {!isPlaying ? (
                  <TouchableOpacity
                    style={[styles.bigBtn, styles.bigBtnSing]}
                    onPress={() => playWithKid(entry)}
                  >
                    <Text style={styles.bigBtnText}>🎤 Спеть со взрослым</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.bigBtn, styles.bigBtnStop]}
                    onPress={stopPlayback}
                  >
                    <Text style={styles.bigBtnText}>■ Стоп</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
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
    justifyContent: 'space-between',
  },
  backBtn: { padding: 8 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  heroText: { color: '#DDD', fontSize: 13, flex: 1, lineHeight: 18 },
  recordPanel: {
    backgroundColor: '#16213E',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F39C12',
    gap: 10,
  },
  panelTitle: {
    color: '#F39C12',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  fieldLabel: { color: '#AAA', fontSize: 12, marginTop: 4 },
  presetRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 50,
    backgroundColor: '#0F1A2E',
    borderWidth: 2,
    borderColor: '#2A2A4A',
  },
  presetChipActive: {
    borderColor: '#F39C12',
    backgroundColor: '#2A2A4A',
  },
  presetText: { color: '#AAA', fontSize: 13, fontWeight: '600' },
  presetTextActive: { color: '#FFD700' },
  parentNameInput: {
    backgroundColor: '#0F1A2E',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#FFF',
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    minWidth: 100,
  },
  titleInput: {
    backgroundColor: '#0F1A2E',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFF',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  recordBtnWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  recordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E94560',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 50,
  },
  recordBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  recordingState: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  recordingTimer: { color: '#E94560', fontSize: 18, fontWeight: '700' },
  stopBtn: {
    backgroundColor: '#B0344A',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 50,
  },
  errorText: { color: '#E94560', fontSize: 12, textAlign: 'center' },
  hint: { color: '#888', fontSize: 11, fontStyle: 'italic' },
  singingPanel: {
    backgroundColor: '#16213E',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    gap: 10,
    borderWidth: 2,
    borderColor: '#2ECC71',
  },
  singingTitle: { color: '#2ECC71', fontSize: 15, fontWeight: '700' },
  libraryTitle: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginTop: 6,
  },
  emptyCard: {
    backgroundColor: '#16213E',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  emptyEmoji: { fontSize: 52 },
  emptyHint: {
    color: '#AAA',
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 18,
  },
  list: { gap: 10 },
  row: {
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 8,
  },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  rowMeta: { color: '#888', fontSize: 11 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  bigBtn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 50,
    alignItems: 'center',
  },
  bigBtnSing: { backgroundColor: '#2ECC71' },
  bigBtnStop: { backgroundColor: '#B0344A' },
  bigBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});
