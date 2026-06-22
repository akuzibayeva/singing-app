import { useCallback, useEffect, useState } from 'react';
import type { VoiceInstrument } from './useVoicePlayer';

// «Сочини мелодию»: храним последовательность нот, а не аудио. Мелодия —
// это midi-события, проигрываемые через soundfont. Так весит копейки,
// можно хранить сотни мелодий в localStorage.

export interface MelodyNote {
  midi: number;
  startMs: number;
  durationMs: number;
}

export interface Melody {
  id: string;
  name: string;
  notes: MelodyNote[];
  instrument: VoiceInstrument;
  createdAt: number;
}

const KEY = 'vt_melodies';
const MAX_ENTRIES = 30;

function load(): Melody[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return raw ? (JSON.parse(raw) as Melody[]) : [];
  } catch {
    return [];
  }
}

function persist(entries: Melody[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KEY, JSON.stringify(entries));
    }
  } catch {
    // ignore
  }
}

let _entries: Melody[] = load();
const _listeners = new Set<(e: Melody[]) => void>();

function emit(): void {
  const snapshot = [..._entries];
  _listeners.forEach(l => l(snapshot));
}

export function useMelodies() {
  const [entries, setEntries] = useState<Melody[]>(_entries);

  useEffect(() => {
    _listeners.add(setEntries);
    return () => {
      _listeners.delete(setEntries);
    };
  }, []);

  const add = useCallback(
    (notes: MelodyNote[], instrument: VoiceInstrument, name?: string) => {
      const entry: Melody = {
        id: `mel-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: name || `Мелодия ${_entries.length + 1}`,
        notes,
        instrument,
        createdAt: Date.now(),
      };
      _entries = [entry, ..._entries].slice(0, MAX_ENTRIES);
      persist(_entries);
      emit();
      return entry;
    },
    [],
  );

  const remove = useCallback((id: string) => {
    _entries = _entries.filter(e => e.id !== id);
    persist(_entries);
    emit();
  }, []);

  const rename = useCallback((id: string, name: string) => {
    _entries = _entries.map(e => (e.id === id ? { ...e, name } : e));
    persist(_entries);
    emit();
  }, []);

  return { entries, add, remove, rename };
}
