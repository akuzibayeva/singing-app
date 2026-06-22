import { useCallback, useEffect, useRef, useState } from 'react';
import type { Song, SongNote } from '@/constants/songs';

export interface KaraokeState {
  isPlaying: boolean;
  elapsedMs: number;
  currentIndex: number;
  current: SongNote | null;
  next: SongNote | null;
  hits: boolean[];
  score: number;
  finished: boolean;
}

const HIT_TOLERANCE_SEMITONES = 1;

function songEnd(song: Song): number {
  if (song.notes.length === 0) return 0;
  const last = song.notes[song.notes.length - 1];
  return last.start + last.duration + 500;
}

export function useKaraoke(song: Song) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hits, setHits] = useState<boolean[]>(() => song.notes.map(() => false));

  const startedAtRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const songRef = useRef(song);
  songRef.current = song;
  const hitsRef = useRef(hits);
  hitsRef.current = hits;

  useEffect(() => {
    setHits(song.notes.map(() => false));
    setElapsedMs(0);
  }, [song]);

  const tick = useCallback(() => {
    if (startedAtRef.current == null) return;
    const now = performance.now();
    const e = now - startedAtRef.current;
    setElapsedMs(e);
    if (e >= songEnd(songRef.current)) {
      setIsPlaying(false);
      startedAtRef.current = null;
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const play = useCallback(() => {
    setHits(songRef.current.notes.map(() => false));
    setElapsedMs(0);
    startedAtRef.current = performance.now();
    setIsPlaying(true);
    rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const pause = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    setIsPlaying(false);
    startedAtRef.current = null;
  }, []);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const currentIndex = song.notes.findIndex(
    n => elapsedMs >= n.start && elapsedMs < n.start + n.duration,
  );
  const upcomingIndex =
    currentIndex >= 0
      ? currentIndex
      : song.notes.findIndex(n => n.start > elapsedMs);

  const current = currentIndex >= 0 ? song.notes[currentIndex] : null;
  const next =
    upcomingIndex >= 0 && upcomingIndex + 1 < song.notes.length
      ? song.notes[upcomingIndex + 1]
      : null;

  const registerPitch = useCallback((midi: number | null) => {
    if (midi == null) return;
    const e = startedAtRef.current ? performance.now() - startedAtRef.current : 0;
    const idx = songRef.current.notes.findIndex(
      n => e >= n.start && e < n.start + n.duration,
    );
    if (idx < 0) return;
    const note = songRef.current.notes[idx];
    // Партия маскота — не оцениваем голос ребёнка (даже если случайно попал).
    if (note.byMascot) return;
    if (hitsRef.current[idx]) return;
    const diff = Math.abs(((midi - note.midi) % 12 + 18) % 12 - 6); // pitch class distance ignoring octave
    if (diff <= HIT_TOLERANCE_SEMITONES) {
      setHits(prev => {
        if (prev[idx]) return prev;
        const copy = prev.slice();
        copy[idx] = true;
        return copy;
      });
    }
  }, []);

  // Считаем только детские ноты: партия маскота не учитывается ни в очках,
  // ни в максимуме (иначе дуэт всегда был бы 50%).
  const childNotes = song.notes.filter(n => !n.byMascot);
  const childHits = song.notes
    .map((n, i) => (n.byMascot ? null : hits[i]))
    .filter((v): v is boolean => v !== null);
  const hitCount = childHits.filter(Boolean).length;
  const score = childNotes.length === 0 ? 0 : Math.round((hitCount / childNotes.length) * 100);
  const finished = !isPlaying && elapsedMs > 0 && elapsedMs >= songEnd(song);

  const state: KaraokeState = {
    isPlaying,
    elapsedMs,
    currentIndex,
    current,
    next,
    hits,
    score,
    finished,
  };

  return { state, play, pause, registerPitch };
}
