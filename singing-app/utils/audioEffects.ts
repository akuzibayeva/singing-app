// Эффекты Web Audio для студии. Применяются ТОЛЬКО при воспроизведении —
// сами записи остаются «чистыми» MP3. Это экономит и место, и время на
// перекодирование (см. договорённость в roadmap-сессии).

export type EffectId = 'none' | 'echo' | 'chorus' | 'robot' | 'chipmunk';

export interface EffectDef {
  id: EffectId;
  emoji: string;
  name: string;
  description: string;
}

export const EFFECTS: EffectDef[] = [
  { id: 'none',     emoji: '🎤', name: 'Чисто',    description: 'Как ты пела' },
  { id: 'echo',     emoji: '🏔️', name: 'Эхо',      description: 'Будто в горах' },
  { id: 'chorus',   emoji: '👥', name: 'Хор',      description: 'Как будто вас много' },
  { id: 'robot',    emoji: '🤖', name: 'Робот',    description: 'Бзззт-бзззт' },
  { id: 'chipmunk', emoji: '🐿️', name: 'Бурундук', description: 'Тонким голоском' },
];

export async function decodeDataUrlToBuffer(
  ctx: AudioContext,
  dataUrl: string,
): Promise<AudioBuffer> {
  const blob = await (await fetch(dataUrl)).blob();
  const arr = await blob.arrayBuffer();
  return await ctx.decodeAudioData(arr);
}

export async function decodeBlobToBuffer(
  ctx: AudioContext,
  blob: Blob,
): Promise<AudioBuffer> {
  const arr = await blob.arrayBuffer();
  return await ctx.decodeAudioData(arr);
}

interface PlayHandle {
  stop: () => void;
}

// Запускает плеер AudioBuffer с заданным эффектом. Возвращает stop() —
// важно вызвать в onEnded / при размонтировании, иначе чорус-LFO будет
// жить дальше и есть CPU.
export function playBufferWithEffect(
  ctx: AudioContext,
  buffer: AudioBuffer,
  effect: EffectId,
  onEnded?: () => void,
): PlayHandle {
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  // Узлы, которые надо явно остановить (LFO в chorus).
  const cleanups: (() => void)[] = [];
  let lastNode: AudioNode = source;

  switch (effect) {
    case 'chipmunk':
      // Просто ускоряем — поднимет питч на ~7 полутонов.
      source.playbackRate.value = 1.6;
      break;

    case 'robot': {
      // Медленнее + дисторшн + лоу-пасс = «механический» голос.
      source.playbackRate.value = 0.78;
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDistortionCurve(40);
      shaper.oversample = '4x';
      lastNode.connect(shaper);
      lastNode = shaper;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      lastNode.connect(lp);
      lastNode = lp;
      break;
    }

    case 'echo': {
      // Параллельная цепь: dry + delay с фидбэком.
      const mix = ctx.createGain();
      const dry = ctx.createGain();
      dry.gain.value = 0.75;
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.32;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.42;
      const wet = ctx.createGain();
      wet.gain.value = 0.6;

      source.connect(dry).connect(mix);
      source.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(wet).connect(mix);

      lastNode = mix;
      break;
    }

    case 'chorus': {
      // LFO-модулированный delay — «утолщает» звук, эмулирует несколько голосов.
      const mix = ctx.createGain();
      const dry = ctx.createGain();
      dry.gain.value = 0.65;
      source.connect(dry).connect(mix);

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 1.5;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.004; // ±4 мс модуляция

      const delay = ctx.createDelay(0.1);
      delay.delayTime.value = 0.022;

      lfo.connect(lfoDepth);
      lfoDepth.connect(delay.delayTime);

      const wet = ctx.createGain();
      wet.gain.value = 0.55;
      source.connect(delay).connect(wet).connect(mix);

      lfo.start();
      cleanups.push(() => {
        try {
          lfo.stop();
        } catch {
          // already stopped
        }
      });

      lastNode = mix;
      break;
    }

    case 'none':
    default:
      // Без обработки.
      break;
  }

  lastNode.connect(ctx.destination);

  let isStopped = false;
  const finish = () => {
    if (isStopped) return;
    isStopped = true;
    cleanups.forEach(fn => fn());
    onEnded?.();
  };

  source.onended = finish;
  source.start();

  return {
    stop: () => {
      if (isStopped) return;
      try {
        source.stop();
      } catch {
        // already stopped
      }
      finish();
    },
  };
}

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 256;
  // TS 5.9 трактует new Float32Array(n) как Float32Array<ArrayBufferLike>,
  // а WaveShaperNode.curve хочет Float32Array<ArrayBuffer>. Создаём буфер явно.
  const buffer = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}
