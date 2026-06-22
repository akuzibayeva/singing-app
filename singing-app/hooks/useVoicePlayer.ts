import { useCallback, useEffect, useRef, useState } from 'react';
import Soundfont from 'soundfont-player';

const NOTE_LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function midiToNoteName(midi: number): string {
  const idx = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTE_LETTERS[idx]}${oct}`;
}

export type VoiceInstrument =
  | 'choir_aahs'
  | 'voice_oohs'
  | 'flute'
  | 'acoustic_grand_piano'
  | 'acoustic_guitar_nylon'
  | 'violin';

export function useVoicePlayer(instrument: VoiceInstrument = 'choir_aahs') {
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const playerRef = useRef<Soundfont.Player | null>(null);
  const loadingRef = useRef(false);

  const ensureLoaded = useCallback(async () => {
    if (playerRef.current || loadingRef.current) return playerRef.current;
    loadingRef.current = true;
    setLoading(true);
    try {
      if (!ctxRef.current) {
        ctxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const player = await Soundfont.instrument(ctxRef.current, instrument as any, {
        soundfont: 'MusyngKite',
      });
      playerRef.current = player;
      setReady(true);
      return player;
    } catch (e) {
      return null;
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [instrument]);

  const play = useCallback(
    async (midi: number, durationSec: number = 1.5) => {
      const player = await ensureLoaded();
      if (!player || !ctxRef.current) return;
      try {
        if (ctxRef.current.state === 'suspended') {
          await ctxRef.current.resume();
        }
        player.play(midiToNoteName(midi), 0, { duration: durationSec, gain: 2 });
      } catch {}
    },
    [ensureLoaded],
  );

  useEffect(() => {
    return () => {
      try {
        playerRef.current?.stop();
        ctxRef.current?.close();
      } catch {}
    };
  }, []);

  return { play, ready, loading, preload: ensureLoaded };
}
