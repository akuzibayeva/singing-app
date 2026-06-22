import { useCallback, useEffect, useRef, useState } from 'react';
import type { AmbientId } from '@/constants/ambients';

// Фаза 3.4 README — звуки природы программной генерацией. Никаких файлов:
// всё собирается из WebAudio-узлов (BufferSource + filters + LFO + случайные
// «события»). Отдельный AudioContext, чтобы не конфликтовать с микрофоном
// (useAudioPitch создаёт свой контекст для анализа).

// Длина базового буфера белого шума. 2 секунды достаточно для естественного
// зацикливания без слышимого «клика» на границе.
const NOISE_BUFFER_SEC = 2;

// Громкость мастер-узла. Делает фон достаточно тихим, чтобы не глушить
// детский голос и не вызывать петлю обратной связи через микрофон.
const MASTER_GAIN = 0.18;

// Описание активной сцены — что нужно остановить и убрать при смене фона.
interface SceneNodes {
  // Все непрерывные источники (BufferSource'ы шума, LFO-осцилляторы).
  sources: AudioScheduledSourceNode[];
  // Все интервалы дискретных событий (птицы, сверчки, эхо).
  intervals: ReturnType<typeof setInterval>[];
}

function makeNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * NOISE_BUFFER_SEC, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

// Стационарный шум через BufferSource (loop). filterChain — массив узлов,
// собирается отдельно и подключается между источником и destination.
function makeNoiseSource(
  ctx: AudioContext,
  buffer: AudioBuffer,
  filterChain: AudioNode[],
  master: GainNode,
  gain: number,
): AudioScheduledSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const localGain = ctx.createGain();
  localGain.gain.value = gain;
  let last: AudioNode = src;
  last.connect(localGain);
  last = localGain;
  for (const f of filterChain) {
    last.connect(f);
    last = f;
  }
  last.connect(master);
  src.start(0);
  return src;
}

// Короткий «свист» птицы — частотный sweep синусоиды через ADSR-обёртку.
function chirp(ctx: AudioContext, master: GainNode, baseFreq: number, durationMs: number) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const now = ctx.currentTime;
  const dur = durationMs / 1000;
  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.linearRampToValueAtTime(baseFreq * 1.3, now + dur * 0.4);
  osc.frequency.linearRampToValueAtTime(baseFreq * 0.9, now + dur);
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(0.08, now + 0.02);
  g.gain.linearRampToValueAtTime(0, now + dur);
  osc.connect(g).connect(master);
  osc.start(now);
  osc.stop(now + dur + 0.05);
}

// Короткий «треск» сверчка — два-три ультра-коротких импульса с большой
// частотой через bandpass.
function cricket(ctx: AudioContext, master: GainNode) {
  const now = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 4500 + Math.random() * 800;
    const t = now + i * 0.06;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.04, t + 0.01);
    g.gain.linearRampToValueAtTime(0, t + 0.04);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + 0.06);
  }
}

// Горное эхо: одиночный «уу» через delay+feedback, чтобы получился отзвук.
function echoCall(ctx: AudioContext, master: GainNode) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const delay = ctx.createDelay(2.0);
  const fb = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = 'sine';
  osc.frequency.value = 320 + Math.random() * 80;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(0.06, now + 0.05);
  g.gain.linearRampToValueAtTime(0, now + 0.5);
  delay.delayTime.value = 0.45;
  fb.gain.value = 0.5;
  osc.connect(g);
  g.connect(master);
  g.connect(delay);
  delay.connect(fb);
  fb.connect(delay);
  fb.connect(master);
  osc.start(now);
  osc.stop(now + 0.6);
}

// LFO для медленной модуляции gain (волны моря). Возвращает осциллятор —
// его нужно положить в sources чтобы потом остановить.
function attachLfo(
  ctx: AudioContext,
  target: AudioParam,
  rateHz: number,
  depth: number,
  base: number,
): OscillatorNode {
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = rateHz;
  lfoGain.gain.value = depth;
  target.value = base;
  lfo.connect(lfoGain).connect(target);
  lfo.start();
  return lfo;
}

function buildScene(ctx: AudioContext, master: GainNode, id: AmbientId, noise: AudioBuffer): SceneNodes {
  const sources: AudioScheduledSourceNode[] = [];
  const intervals: ReturnType<typeof setInterval>[] = [];

  if (id === 'rain') {
    // Дождь — белый шум через highpass (стук капель — высокие).
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1500;
    sources.push(makeNoiseSource(ctx, noise, [hp], master, 0.6));
  }

  if (id === 'sea') {
    // Море — низкочастотный шум с медленным LFO «волн».
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    const gainStage = ctx.createGain();
    sources.push(makeNoiseSource(ctx, noise, [lp, gainStage], master, 0.9));
    // 1 волна каждые ~8 секунд.
    sources.push(attachLfo(ctx, gainStage.gain, 0.12, 0.5, 0.6));
  }

  if (id === 'forest') {
    // Лес — тихий шум листвы + случайные птицы каждые 3–6 сек.
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 800;
    bp.Q.value = 0.5;
    sources.push(makeNoiseSource(ctx, noise, [bp], master, 0.4));
    const birdsInterval = setInterval(() => {
      const freqs = [1800, 2200, 2600, 3000, 3400];
      chirp(ctx, master, freqs[Math.floor(Math.random() * freqs.length)], 200 + Math.random() * 200);
    }, 3500);
    intervals.push(birdsInterval);
  }

  if (id === 'night') {
    // Ночь — еле слышный низкий шум + сверчки.
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    sources.push(makeNoiseSource(ctx, noise, [lp], master, 0.5));
    const cricketsInterval = setInterval(() => {
      cricket(ctx, master);
    }, 1200);
    intervals.push(cricketsInterval);
  }

  if (id === 'mountains') {
    // Горы — почти тишина + редкие эхо-зовы.
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 150;
    sources.push(makeNoiseSource(ctx, noise, [lp], master, 0.3));
    const echoInterval = setInterval(() => {
      echoCall(ctx, master);
    }, 6500);
    intervals.push(echoInterval);
  }

  return { sources, intervals };
}

export function useAmbient() {
  const [playing, setPlaying] = useState<AmbientId | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const noiseRef = useRef<AudioBuffer | null>(null);
  const sceneRef = useRef<SceneNodes | null>(null);

  const teardownScene = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    for (const s of scene.sources) {
      try {
        s.stop();
      } catch {}
    }
    for (const i of scene.intervals) clearInterval(i);
    sceneRef.current = null;
  }, []);

  const play = useCallback(
    async (id: AmbientId) => {
      if (!ctxRef.current) {
        const Ctx = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
        const ctx = new Ctx();
        ctxRef.current = ctx;
        const master = ctx.createGain();
        master.gain.value = MASTER_GAIN;
        master.connect(ctx.destination);
        masterRef.current = master;
        noiseRef.current = makeNoiseBuffer(ctx);
      }
      const ctx = ctxRef.current!;
      const master = masterRef.current!;
      const noise = noiseRef.current!;
      if (ctx.state === 'suspended') await ctx.resume();

      teardownScene();
      sceneRef.current = buildScene(ctx, master, id, noise);
      setPlaying(id);
    },
    [teardownScene],
  );

  const stop = useCallback(() => {
    teardownScene();
    setPlaying(null);
  }, [teardownScene]);

  useEffect(() => {
    return () => {
      teardownScene();
      try {
        ctxRef.current?.close();
      } catch {}
      ctxRef.current = null;
      masterRef.current = null;
      noiseRef.current = null;
    };
  }, [teardownScene]);

  return { playing, play, stop };
}
