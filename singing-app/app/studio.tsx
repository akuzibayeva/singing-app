import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { Image, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useRecorder } from '@/hooks/useRecorder';
import { useStudioRecordings, type StudioRecording } from '@/hooks/useStudioRecordings';
import { Mascot } from '@/components/Mascot';
import { PointingHand } from '@/components/PointingHand';
import {
  EFFECTS,
  decodeDataUrlToBuffer,
  playBufferWithEffect,
  type EffectId,
} from '@/utils/audioEffects';
import {
  MINI_CLIP_THEMES,
  downloadMiniClip,
  generateMiniClipDataUrl,
  type MiniClipTheme,
} from '@/utils/miniClips';

export default function StudioScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const studio = useStudioRecordings();

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [recordingSec, setRecordingSec] = useState(0);

  // Один AudioContext на весь экран — создаём лениво в первой play() (user gesture).
  const ctxRef = useRef<AudioContext | null>(null);
  // Кэш декодированных буферов: одна запись декодируется один раз.
  const bufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [miniClipFor, setMiniClipFor] = useState<StudioRecording | null>(null);
  // Текущий play-handle — чтобы остановить при смене записи / эффекта.
  const playHandleRef = useRef<{ stop: () => void } | null>(null);

  const recorder = useRecorder(stream, {
    onRecorded: async (rec, blob) => {
      await studio.add(blob, rec.durationMs);
      // Стикер за первую запись в студии.
      if (!profile.stickers.includes('studio-first')) {
        update({
          stickers: [...profile.stickers, 'studio-first'],
          totalStars: profile.totalStars + 3,
        });
      }
    },
  });

  const greetedRef = useRef(false);
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(() => {
      voice.speak(
        'Это студия! Запиши свой голос, а потом поиграй с эффектами — эхо, робот, бурундук!',
        { rate: 0.95 },
      );
    }, 400);
    return () => {
      clearTimeout(t);
      voice.stop();
      playHandleRef.current?.stop();
      // Освобождаем mic при выходе с экрана.
      stream?.getTracks().forEach(t => t.stop());
      ctxRef.current?.close().catch(() => {});
    };
  }, []);

  // Таймер записи — обновляет секундомер каждые 200мс.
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

  const ensureCtx = useCallback(() => {
    if (!ctxRef.current) {
      try {
        ctxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      } catch {
        return null;
      }
    }
    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {});
    }
    return ctxRef.current;
  }, []);

  const requestMic = useCallback(async () => {
    if (stream) return stream;
    try {
      // noiseSuppression: false — чтобы не резать тихие детские нотки.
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

  const handleStart = useCallback(async () => {
    if (!stream) {
      const ok = await requestMic();
      if (!ok) return;
      // useRecorder.start использует props.stream через зависимости —
      // первой нажатой кнопкой может зацепить старое (null) значение. Дадим
      // следующему рендеру подхватить stream.
      setTimeout(() => recorder.start(), 50);
      return;
    }
    recorder.start();
  }, [recorder, requestMic, stream]);

  const stopAnyPlayback = useCallback(() => {
    playHandleRef.current?.stop();
    playHandleRef.current = null;
    setPlayingId(null);
  }, []);

  const handlePlay = useCallback(
    async (entry: StudioRecording, effect: EffectId) => {
      stopAnyPlayback();
      const ctx = ensureCtx();
      if (!ctx) return;
      let buffer = bufferCacheRef.current.get(entry.id);
      if (!buffer) {
        try {
          buffer = await decodeDataUrlToBuffer(ctx, entry.dataUrl);
          bufferCacheRef.current.set(entry.id, buffer);
        } catch {
          return;
        }
      }
      const handle = playBufferWithEffect(ctx, buffer, effect, () => {
        if (playHandleRef.current === handle) {
          playHandleRef.current = null;
          setPlayingId(null);
        }
      });
      playHandleRef.current = handle;
      setPlayingId(entry.id);
    },
    [ensureCtx, stopAnyPlayback],
  );

  const handleRemove = useCallback(
    (entry: StudioRecording) => {
      if (typeof window !== 'undefined') {
        const ok = window.confirm?.('Удалить запись?');
        if (!ok) return;
      }
      if (playingId === entry.id) stopAnyPlayback();
      bufferCacheRef.current.delete(entry.id);
      studio.remove(entry.id);
    },
    [playingId, stopAnyPlayback, studio],
  );

  const handleDownload = useCallback((entry: StudioRecording) => {
    if (typeof document === 'undefined') return;
    const a = document.createElement('a');
    a.href = entry.dataUrl;
    a.download = `studio-${new Date(entry.createdAt).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.mp3`;
    a.click();
  }, []);

  const exit = () => {
    stopAnyPlayback();
    voice.stop();
    if (recorder.isRecording) recorder.stop();
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={exit} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Студия</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.hero}>
        <Mascot
          isSpeaking={voice.isSpeaking}
          size={56}
          emotion={recorder.isRecording ? 'singing' : 'idle'}
        />
        <Text style={styles.heroText}>
          Запиши песню — потом включи эффект и слушай, как звучит со «звёздами»!
        </Text>
      </View>

      <View style={styles.recordPanel}>
        {!recorder.isRecording ? (
          <View style={styles.recordBtnRow}>
            {studio.entries.length === 0 && !micError && (
              <PointingHand direction="right" size={28} />
            )}
            <TouchableOpacity style={styles.recordBtn} onPress={handleStart}>
              <Text style={styles.recordBtnDot}>●</Text>
              <Text style={styles.recordBtnText}>Запись</Text>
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
      </View>

      <Text style={styles.libraryTitle}>
        Мои песни — {studio.entries.length}{studio.entries.length >= studio.max ? ` (лимит ${studio.max})` : ''}
      </Text>

      {studio.entries.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyEmoji}>🎙</Text>
          <Text style={styles.emptyHint}>
            Нажми «Запись», спой 5–10 секунд — и здесь появится первая песня.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {studio.entries.map((entry, i) => (
            <RecordingRow
              key={entry.id}
              entry={entry}
              index={studio.entries.length - i}
              isPlaying={playingId === entry.id}
              onPlay={effect => handlePlay(entry, effect)}
              onStop={stopAnyPlayback}
              onRemove={() => handleRemove(entry)}
              onDownload={() => handleDownload(entry)}
              onMiniClip={() => setMiniClipFor(entry)}
              onToggleFamily={() => {
                studio.toggleForFamily(entry.id);
                // Стикер за первую запись, отправленную на семейную стену.
                if (!entry.forFamily && !profile.stickers.includes('family-wall')) {
                  update({ stickers: [...profile.stickers, 'family-wall'] });
                }
              }}
            />
          ))}
        </View>
      )}

      <MiniClipModal
        entry={miniClipFor}
        childName={profile.name}
        onClose={() => setMiniClipFor(null)}
        onSaved={() => {
          const newStickers: string[] = [];
          if (!profile.stickers.includes('miniclip-first')) newStickers.push('miniclip-first');
          update({
            miniClipsCount: profile.miniClipsCount + 1,
            stickers: newStickers.length
              ? [...new Set([...profile.stickers, ...newStickers])]
              : profile.stickers,
          });
        }}
      />
    </ScrollView>
  );
}

function RecordingRow({
  entry,
  index,
  isPlaying,
  onPlay,
  onStop,
  onRemove,
  onDownload,
  onToggleFamily,
  onMiniClip,
}: {
  entry: StudioRecording;
  index: number;
  isPlaying: boolean;
  onPlay: (effect: EffectId) => void;
  onStop: () => void;
  onRemove: () => void;
  onDownload: () => void;
  onToggleFamily: () => void;
  onMiniClip: () => void;
}) {
  // Эффект — состояние на строку. По умолчанию «чисто».
  const [effect, setEffect] = useState<EffectId>('none');
  const seconds = Math.round(entry.durationMs / 1000);
  const time = new Date(entry.createdAt).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const date = new Date(entry.createdAt).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'short',
  });

  return (
    <View style={styles.row}>
      <View style={styles.rowHeader}>
        <Text style={styles.rowTitle}>Песня #{index}</Text>
        <Text style={styles.rowMeta}>
          {date} · {time} · {seconds} сек
        </Text>
      </View>

      <View style={styles.effectsRow}>
        {EFFECTS.map(e => {
          const isActive = effect === e.id;
          return (
            <TouchableOpacity
              key={e.id}
              style={[styles.effectChip, isActive && styles.effectChipActive]}
              onPress={() => {
                setEffect(e.id);
                if (isPlaying) onStop();
              }}
            >
              <Text style={styles.effectEmoji}>{e.emoji}</Text>
              <Text style={[styles.effectName, isActive && styles.effectNameActive]}>
                {e.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.actions}>
        {!isPlaying ? (
          <TouchableOpacity
            style={[styles.playBtn]}
            onPress={() => onPlay(effect)}
          >
            <Text style={styles.playBtnText}>▶ Слушать</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.playBtn, styles.playBtnStop]} onPress={onStop}>
            <Text style={styles.playBtnText}>■ Стоп</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.iconBtn, entry.forFamily && { backgroundColor: '#FFD70022', borderColor: '#FFD700' }]}
          onPress={onToggleFamily}
          accessibilityLabel={entry.forFamily ? 'Снять со стены славы' : 'Показать семье'}
        >
          <Text style={[styles.iconBtnText, entry.forFamily && { color: '#FFD700' }]}>
            {entry.forFamily ? '⭐' : '☆'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.iconBtn} onPress={onMiniClip} accessibilityLabel="Сделать мини-клип">
          <Text style={styles.iconBtnText}>🖼</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.iconBtn} onPress={onDownload}>
          <Text style={styles.iconBtnText}>⬇</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.iconBtn} onPress={onRemove}>
          <Text style={[styles.iconBtnText, { color: '#E94560' }]}>✕</Text>
        </TouchableOpacity>
      </View>
    </View>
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
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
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
    padding: 16,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  recordBtnRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  recordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E94560',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 50,
  },
  recordBtnDot: { color: '#FFF', fontSize: 16 },
  recordBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  recordingState: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  recordingTimer: { color: '#E94560', fontSize: 18, fontWeight: '700' },
  stopBtn: {
    backgroundColor: '#B0344A',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 50,
  },
  errorText: { color: '#E94560', fontSize: 12, textAlign: 'center' },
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
    gap: 10,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  rowTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  rowMeta: { color: '#888', fontSize: 11 },
  effectsRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  effectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1A2440',
    borderRadius: 50,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  effectChipActive: {
    borderColor: '#FFD700',
    backgroundColor: '#2A2A4A',
  },
  effectEmoji: { fontSize: 14 },
  effectName: { color: '#AAA', fontSize: 11, fontWeight: '700' },
  effectNameActive: { color: '#FFD700' },
  actions: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  playBtn: {
    backgroundColor: '#3498DB',
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 50,
    flex: 1,
    alignItems: 'center',
  },
  playBtnStop: { backgroundColor: '#B0344A' },
  playBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
});

// Фаза 6.2 — мини-клип (статичная PNG-карточка с аудио). При открытии
// предгенерируем превью для каждой темы — пользователь сразу видит, как
// выглядит карточка, и одним тапом «скачать».
function MiniClipModal({
  entry,
  childName,
  onClose,
  onSaved,
}: {
  entry: StudioRecording | null;
  childName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [theme, setTheme] = useState<MiniClipTheme>('concert');

  const preview = useMemo(() => {
    if (!entry) return null;
    return generateMiniClipDataUrl({
      theme,
      childName,
      durationMs: entry.durationMs,
      subtitle: 'С любовью к музыке',
    });
  }, [entry, theme, childName]);

  if (!entry) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={miniStyles.backdrop}>
        <View style={miniStyles.card}>
          <Text style={miniStyles.title}>🖼 Мини-клип</Text>
          <Text style={miniStyles.hint}>Выбери фон и скачай красивую карточку</Text>

          {preview && (
            <Image
              source={{ uri: preview }}
              style={{ width: '100%', aspectRatio: 8 / 5, borderRadius: 12, marginTop: 10 }}
              resizeMode="contain"
            />
          )}

          <View style={miniStyles.themeRow}>
            {MINI_CLIP_THEMES.map(t => (
              <TouchableOpacity
                key={t.id}
                style={[miniStyles.themeBtn, theme === t.id && miniStyles.themeBtnActive]}
                onPress={() => setTheme(t.id)}
              >
                <Text style={miniStyles.themeEmoji}>{t.emoji}</Text>
                <Text style={miniStyles.themeName}>{t.name}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <TouchableOpacity style={miniStyles.secondaryBtn} onPress={onClose}>
              <Text style={miniStyles.secondaryText}>Закрыть</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={miniStyles.primaryBtn}
              onPress={() => {
                if (!preview) return;
                const ts = new Date(entry.createdAt)
                  .toISOString()
                  .slice(0, 19)
                  .replace(/[:T]/g, '-');
                downloadMiniClip(preview, `clip-${ts}.png`);
                onSaved();
                onClose();
              }}
            >
              <Text style={miniStyles.primaryText}>⬇ Скачать</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const miniStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#00000099',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#1E1E2E',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#3A3A55',
  },
  title: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  hint: { color: '#B0B0C8', fontSize: 13, marginTop: 4 },
  themeRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  themeBtn: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: '#2C2C42',
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#3A3A55',
  },
  themeBtnActive: { borderColor: '#FFD700' },
  themeEmoji: { fontSize: 24 },
  themeName: { color: '#FFF', fontSize: 12, fontWeight: '700', marginTop: 4 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: '#3A3A55',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  secondaryText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  primaryBtn: {
    flex: 1,
    backgroundColor: '#E94560',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
});
