import { useCallback, useEffect, useRef, useState } from 'react';

// Фаза 6.1 README — MediaRecorder для видео + аудио. Без бэкенда: пишем
// в память (blob), можно скачать. В localStorage не кладём — видео файлы
// тяжёлые, кодек webm/vp8 для 30 секунд ≈ 2-5 МБ, что не вписывается.

export interface VideoRecording {
  url: string;
  blob: Blob;
  durationMs: number;
  mimeType: string;
}

// Подбираем поддерживаемый mime — на iOS Safari webm не работает, но video
// API там и так капризное. Падаем на 'video/webm' как самый широкий вариант.
function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c;
    } catch {}
  }
  return 'video/webm';
}

export function useVideoRecorder() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recording, setRecording] = useState<VideoRecording | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef(0);

  const requestCamera = useCallback(async () => {
    setError(null);
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('Камера недоступна в этом браузере');
      }
      const ms = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
      });
      setStream(ms);
      return ms;
    } catch (e) {
      setError('Дай доступ к камере в браузере и попробуй снова.');
      return null;
    }
  }, []);

  const start = useCallback(
    async (existing?: MediaStream) => {
      const ms = existing ?? stream ?? (await requestCamera());
      if (!ms) return;
      // Сбрасываем предыдущую запись, чтобы UI не показывал старое видео.
      if (recording) {
        try { URL.revokeObjectURL(recording.url); } catch {}
        setRecording(null);
      }
      const mime = pickMime();
      try {
        const rec = new MediaRecorder(ms, { mimeType: mime });
        chunksRef.current = [];
        rec.ondataavailable = e => {
          if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
        };
        rec.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: mime });
          const url = URL.createObjectURL(blob);
          setRecording({
            url,
            blob,
            durationMs: Date.now() - startedAtRef.current,
            mimeType: mime,
          });
          setIsRecording(false);
        };
        recorderRef.current = rec;
        startedAtRef.current = Date.now();
        rec.start(250);
        setIsRecording(true);
      } catch (e) {
        setError('Не получилось начать запись. Возможно, браузер не поддерживает запись.');
      }
    },
    [stream, recording, requestCamera],
  );

  const stop = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    recorderRef.current = null;
  }, []);

  const stopCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      setStream(null);
    }
  }, [stream]);

  const download = useCallback(
    (filename = 'concert.webm') => {
      if (!recording) return;
      const a = document.createElement('a');
      a.href = recording.url;
      a.download = filename;
      a.click();
    },
    [recording],
  );

  const clearRecording = useCallback(() => {
    if (recording) {
      try { URL.revokeObjectURL(recording.url); } catch {}
    }
    setRecording(null);
  }, [recording]);

  useEffect(() => {
    return () => {
      try { recorderRef.current?.stop(); } catch {}
      stream?.getTracks().forEach(t => t.stop());
      if (recording) {
        try { URL.revokeObjectURL(recording.url); } catch {}
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    stream,
    isRecording,
    recording,
    error,
    requestCamera,
    start,
    stop,
    stopCamera,
    download,
    clearRecording,
  };
}
