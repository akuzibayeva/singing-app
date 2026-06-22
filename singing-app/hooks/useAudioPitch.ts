import { useState, useRef, useCallback } from 'react';
import { PitchDetector } from 'pitchy';
import { trackVoiceStart, trackVoiceStop } from './useVoiceHealth';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function frequencyToNote(freq: number): { note: string; cents: number; octave: number; midi: number } {
  const A4 = 440;
  const semitones = 12 * Math.log2(freq / A4);
  const rounded = Math.round(semitones);
  const cents = Math.round((semitones - rounded) * 100);
  const noteIndex = ((rounded % 12) + 12 + 9) % 12;
  const octave = Math.floor((rounded + 9) / 12) + 4;
  const midi = rounded + 69;
  return { note: NOTE_NAMES[noteIndex], cents, octave, midi };
}

// Медиана списка чисел. Менее чувствительна к выбросам, чем среднее,
// поэтому случайный «глюк» pitchy не дёрнет шарик.
function median(arr: number[]): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) return (sorted[mid - 1] + sorted[mid]) / 2;
  return sorted[mid];
}

export type PitchStatus = 'low' | 'perfect' | 'high' | null;

export interface PitchData {
  note: string;
  octave: number;
  cents: number;
  frequency: number;
  midi: number;
  clarity: number;
  status: PitchStatus;
}

export interface AudioPitchOptions {
  // Под детский голос. Фундаментальный тон обычно 250–500 Гц, но границы
  // расширены, чтобы захватить и более низкие/высокие нотки.
  freqMin?: number;
  freqMax?: number;
  minClarity?: number;
  minRms?: number;
}

const DEFAULT_FREQ_MIN = 150;
const DEFAULT_FREQ_MAX = 900;
// Максимально мягкие пороги: ребёнок может петь очень тихо/неуверенно.
// Лучше «шумит, но реагирует», чем «молчит из-за высокой планки».
const DEFAULT_MIN_CLARITY = 0.7;
const DEFAULT_MIN_RMS = 0.004;

// Минимальный набор стабильных фреймов и небольшое окно медианы — шарик
// почти моментально следует за голосом, на тихих микрофонах это критично.
const STABLE_FRAMES_REQUIRED = 2;
const FREQ_TOLERANCE_RATIO = 0.07;
const MEDIAN_WINDOW = 3;

// Если новая частота отличается от предыдущей стабильной примерно в 2 раза —
// это почти всегда октавная ошибка pitchy, а не реальный прыжок голосом.
// Возвращает «исправленную» частоту, если стоит её скорректировать.
function octaveCorrect(freq: number, lastStable: number, freqMin: number, freqMax: number): number {
  if (lastStable <= 0) return freq;
  const ratio = freq / lastStable;
  // Уехали на октаву ВВЕРХ — попробуем взять фундаментал (÷2).
  if (ratio > 1.8 && ratio < 2.2) {
    const halved = freq / 2;
    if (halved >= freqMin && halved <= freqMax) return halved;
  }
  // Уехали на октаву ВНИЗ — попробуем поднять (×2).
  if (ratio > 0.45 && ratio < 0.55) {
    const doubled = freq * 2;
    if (doubled >= freqMin && doubled <= freqMax) return doubled;
  }
  return freq;
}

export function useAudioPitch(onPitch?: (p: PitchData | null) => void, opts: AudioPitchOptions = {}) {
  const freqMin = opts.freqMin ?? DEFAULT_FREQ_MIN;
  const freqMax = opts.freqMax ?? DEFAULT_FREQ_MAX;
  const minClarity = opts.minClarity ?? DEFAULT_MIN_CLARITY;
  const minRms = opts.minRms ?? DEFAULT_MIN_RMS;

  const [isListening, setIsListening] = useState(false);
  const [pitch, setPitch] = useState<PitchData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<PitchDetector<Float32Array<ArrayBuffer>> | null>(null);
  const inputBufRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const rafRef = useRef<number | null>(null);
  const onPitchRef = useRef(onPitch);
  onPitchRef.current = onPitch;

  const recentFreqsRef = useRef<number[]>([]);
  const stableCountRef = useRef(0);
  const lastFreqRef = useRef(-1);
  // Последняя «доверенная» частота — для коррекции октавных скачков.
  const lastStableFreqRef = useRef(-1);

  const emit = useCallback((p: PitchData | null) => {
    setPitch(p);
    onPitchRef.current?.(p);
  }, []);

  const analyse = useCallback(() => {
    const analyser = analyserRef.current;
    const ctx = audioCtxRef.current;
    const detector = detectorRef.current;
    const buf = inputBufRef.current;
    if (!analyser || !ctx || !detector || !buf) return;

    analyser.getFloatTimeDomainData(buf);
    let sumSq = 0;
    for (let i = 0; i < buf.length; i++) sumSq += buf[i] * buf[i];
    const rms = Math.sqrt(sumSq / buf.length);
    const [rawFreq, clarity] = detector.findPitch(buf, ctx.sampleRate);

    // Поправка на октавный «прыжок». Доверяем pitchy только при очень высокой
    // ясности — иначе чиним опираясь на последнюю стабильную частоту.
    const freq =
      clarity > 0.97
        ? rawFreq
        : octaveCorrect(rawFreq, lastStableFreqRef.current, freqMin, freqMax);

    if (rms > minRms && clarity > minClarity && freq > freqMin && freq < freqMax) {
      const lastFreq = lastFreqRef.current;
      if (lastFreq > 0 && Math.abs(freq - lastFreq) < lastFreq * FREQ_TOLERANCE_RATIO) {
        stableCountRef.current++;
      } else {
        stableCountRef.current = 1;
      }
      lastFreqRef.current = freq;

      if (stableCountRef.current >= STABLE_FRAMES_REQUIRED) {
        recentFreqsRef.current.push(freq);
        if (recentFreqsRef.current.length > MEDIAN_WINDOW) recentFreqsRef.current.shift();
        // Медиана вместо среднего — выбросы не утаскивают шарик.
        const smoothed = median(recentFreqsRef.current);
        lastStableFreqRef.current = smoothed;

        const { note, cents, octave, midi } = frequencyToNote(smoothed);
        const status: PitchStatus =
          cents < -15 ? 'low' : cents > 15 ? 'high' : 'perfect';

        emit({
          note,
          octave,
          cents,
          midi,
          frequency: Math.round(smoothed),
          clarity: Math.round(clarity * 100) / 100,
          status,
        });
      }
    } else {
      stableCountRef.current = 0;
      lastFreqRef.current = -1;
      recentFreqsRef.current = [];
      // lastStableFreqRef НЕ сбрасываем — короткая пауза в пении не должна
      // снова запускать ловлю октавы с нуля.
      emit(null);
    }

    rafRef.current = requestAnimationFrame(analyse);
  }, [emit, freqMin, freqMax, minClarity, minRms]);

  const start = useCallback(async () => {
    try {
      setError(null);
      // noiseSuppression: false — иначе браузер режет тихое пение как «шум».
      // autoGainControl: true — поднимает громкость тихих ноут-микрофонов.
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
      });
      streamRef.current = mic;
      setStream(mic);

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.8;
      analyserRef.current = analyser;

      const detector = PitchDetector.forFloat32Array(analyser.fftSize) as PitchDetector<Float32Array<ArrayBuffer>>;
      detectorRef.current = detector;
      inputBufRef.current = new Float32Array(detector.inputLength);

      const source = ctx.createMediaStreamSource(mic);
      source.connect(analyser);

      recentFreqsRef.current = [];
      stableCountRef.current = 0;
      lastFreqRef.current = -1;
      lastStableFreqRef.current = -1;

      setIsListening(true);
      trackVoiceStart();
      rafRef.current = requestAnimationFrame(analyse);
    } catch {
      setError('Нет доступа к микрофону. Разреши доступ в браузере.');
    }
  }, [analyse]);

  const stop = useCallback(() => {
    const wasListening = !!streamRef.current;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    if (audioCtxRef.current) audioCtxRef.current.close();
    audioCtxRef.current = null;
    analyserRef.current = null;
    streamRef.current = null;
    detectorRef.current = null;
    inputBufRef.current = null;
    lastStableFreqRef.current = -1;
    setStream(null);
    setIsListening(false);
    emit(null);
    if (wasListening) trackVoiceStop();
  }, [emit]);

  return { isListening, pitch, error, stream, start, stop };
}
