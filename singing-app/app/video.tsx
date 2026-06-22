import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useVideoRecorder } from '@/hooks/useVideoRecorder';
import { VIDEO_FRAMES, getVideoFrame } from '@/constants/videoFrames';

// Фаза 6.1 README — видеозапись выступления. Только на вебе (нативное Expo
// в этом проекте не используется). Используем <video> из RN-Web как пробный
// элемент через `dangerouslySetInnerHTML`-обёртку? — Нет, проще: монтируем
// HTMLVideoElement через ref и прикрепляем поток. Это работает в Expo Web.

export default function VideoScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const video = useVideoRecorder();

  const [frameId, setFrameId] = useState(VIDEO_FRAMES[0].id);
  const frame = getVideoFrame(frameId)!;
  const videoRef = useRef<any>(null);
  const previewRef = useRef<any>(null);

  // Веб-only: подключаем поток к <video>. Сначала ждём пока пользователь
  // нажмёт «Включить камеру», потом монтируем srcObject.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (video.stream) {
      el.srcObject = video.stream;
      el.muted = true;
      el.play?.().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [video.stream]);

  // После записи — крутим итоговый файл в превью-плеере.
  useEffect(() => {
    const el = previewRef.current;
    if (!el || !video.recording) return;
    el.src = video.recording.url;
    el.load?.();
  }, [video.recording]);

  // Приветствие маскота при заходе.
  const greetedRef = useRef(false);
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    setTimeout(
      () => voice.speak('Готов(а) к видеосъёмке? Выбери рамку и нажми «Начать».', { rate: 0.95 }),
      400,
    );
    return () => voice.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onStart = async () => {
    voice.stop();
    if (!video.stream) {
      const ms = await video.requestCamera();
      if (!ms) return;
      await video.start(ms);
    } else {
      await video.start();
    }
  };

  const onStop = () => {
    video.stop();
    // Стикер за первую видеозапись.
    if (!profile.stickers.includes('video-first')) {
      update({
        stickers: [...profile.stickers, 'video-first'],
        coins: profile.coins + 3,
        videoRecordingsCount: profile.videoRecordingsCount + 1,
      });
    } else {
      update({ videoRecordingsCount: profile.videoRecordingsCount + 1 });
    }
    voice.speak('Получилось! Хочешь сохранить?', { rate: 0.95, pitch: 1.2 });
  };

  const onDownload = () => {
    const ts = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[:T]/g, '-');
    video.download(`concert-${ts}.webm`);
  };

  // На нативных платформах MediaRecorder для веба недоступен. Покажем
  // подсказку и не пытаемся открыть камеру (без expo-camera это всё равно
  // не сработало бы).
  if (Platform.OS !== 'web') {
    return (
      <View style={styles.fullCenter}>
        <Mascot size={120} emotion="idle" />
        <Text style={styles.title}>Видео — только в браузере</Text>
        <Text style={styles.sub}>Открой приложение через веб-версию, чтобы записать видео.</Text>
        <TouchableOpacity style={styles.bigBtn} onPress={() => router.back()}>
          <Text style={styles.bigBtnText}>Назад</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
        <Text style={styles.backBtnText}>← На карту</Text>
      </TouchableOpacity>

      <View style={styles.heroRow}>
        <Mascot isSpeaking={voice.isSpeaking} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Видеоконцерт 🎬</Text>
          <Text style={styles.sub}>Выбери рамку и сними своё выступление</Text>
        </View>
      </View>

      {/* Рамки */}
      <View style={styles.framesRow}>
        {VIDEO_FRAMES.map(f => (
          <TouchableOpacity
            key={f.id}
            style={[
              styles.frameBtn,
              frameId === f.id && { borderColor: f.borderOuter, borderWidth: 3 },
            ]}
            onPress={() => setFrameId(f.id)}
          >
            <Text style={styles.frameEmoji}>{f.emoji}</Text>
            <Text style={styles.frameName}>{f.name}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Превью камеры — нативный HTML video для совместимости с MediaRecorder */}
      <View style={[styles.videoFrame, { borderColor: frame.borderOuter }]}>
        {/* @ts-expect-error: web-only HTML element */}
        <video
          ref={videoRef}
          style={{
            width: '100%',
            aspectRatio: '1 / 1',
            objectFit: 'cover',
            background: '#000',
            // зеркалим как фронтальную камеру
            transform: 'scaleX(-1)',
          }}
          playsInline
          autoPlay
        />
        {/* Декорации в углах */}
        <View style={[styles.cornerTL]}><Text style={styles.cornerEmoji}>{frame.decorations[0]}</Text></View>
        <View style={[styles.cornerTR]}><Text style={styles.cornerEmoji}>{frame.decorations[1]}</Text></View>
        <View style={[styles.cornerBL]}><Text style={styles.cornerEmoji}>{frame.decorations[2]}</Text></View>
        <View style={[styles.cornerBR]}><Text style={styles.cornerEmoji}>{frame.decorations[3]}</Text></View>
        {/* REC индикатор */}
        {video.isRecording && (
          <View style={styles.recBadge}>
            <Text style={styles.recDot}>●</Text>
            <Text style={styles.recText}>REC</Text>
          </View>
        )}
        {!video.stream && (
          <View style={styles.placeholderOverlay}>
            <Text style={styles.placeholderEmoji}>📷</Text>
            <Text style={styles.placeholderText}>Нажми «Начать», чтобы включить камеру</Text>
          </View>
        )}
      </View>

      {video.error && <Text style={styles.errorText}>{video.error}</Text>}

      {/* Кнопки управления */}
      {!video.isRecording ? (
        <TouchableOpacity
          style={[styles.bigBtn, { backgroundColor: '#E94560' }]}
          onPress={onStart}
        >
          <Text style={styles.bigBtnText}>● Начать запись</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={[styles.bigBtn, { backgroundColor: '#3A3A55' }]}
          onPress={onStop}
        >
          <Text style={styles.bigBtnText}>⏹ Остановить</Text>
        </TouchableOpacity>
      )}

      {/* Результат: превью-плеер + скачать */}
      {video.recording && !video.isRecording && (
        <View style={styles.resultBox}>
          <Text style={styles.sectionTitle}>Готово!</Text>
          {/* @ts-expect-error: web-only HTML element */}
          <video
            ref={previewRef}
            style={{ width: '100%', borderRadius: 12, background: '#000' }}
            controls
            playsInline
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <TouchableOpacity
              style={[styles.bigBtn, { flex: 1, marginTop: 0, backgroundColor: '#2ECC71' }]}
              onPress={onDownload}
            >
              <Text style={styles.bigBtnText}>⬇ Скачать</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.bigBtn, { flex: 1, marginTop: 0, backgroundColor: '#3A3A55' }]}
              onPress={video.clearRecording}
            >
              <Text style={styles.bigBtnText}>✕ Очистить</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.hint}>
            Видео не сохраняется в приложении — скачай файл, чтобы оставить на устройстве.
          </Text>
        </View>
      )}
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
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
  title: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  sub: { color: '#B0B0C8', fontSize: 14, marginTop: 4 },
  framesRow: { flexDirection: 'row', gap: 8, marginBottom: 14, flexWrap: 'wrap' },
  frameBtn: {
    flex: 1,
    minWidth: 80,
    paddingVertical: 10,
    backgroundColor: '#2C2C42',
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#3A3A55',
  },
  frameEmoji: { fontSize: 28 },
  frameName: { color: '#FFF', fontSize: 12, fontWeight: '700', marginTop: 4 },
  videoFrame: {
    position: 'relative',
    borderWidth: 8,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  cornerTL: { position: 'absolute', top: 8, left: 8 },
  cornerTR: { position: 'absolute', top: 8, right: 8 },
  cornerBL: { position: 'absolute', bottom: 8, left: 8 },
  cornerBR: { position: 'absolute', bottom: 8, right: 8 },
  cornerEmoji: { fontSize: 28 },
  recBadge: {
    position: 'absolute',
    top: 14,
    left: '50%',
    transform: [{ translateX: -28 }] as any,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: '#00000088',
    borderRadius: 12,
  },
  recDot: { color: '#E94560', fontSize: 14 },
  recText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  placeholderOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00000099',
  },
  placeholderEmoji: { fontSize: 48 },
  placeholderText: { color: '#FFF', fontSize: 14, marginTop: 8 },
  bigBtn: {
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  bigBtnText: { color: '#FFF', fontSize: 17, fontWeight: '800' },
  resultBox: {
    marginTop: 22,
    backgroundColor: '#2C2C42',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FFD70044',
  },
  sectionTitle: { color: '#FFD700', fontSize: 15, fontWeight: '800', marginBottom: 10 },
  errorText: { color: '#E74C3C', fontSize: 13, marginTop: 10 },
  hint: { color: '#888', fontSize: 12, marginTop: 8, textAlign: 'center' },
});
