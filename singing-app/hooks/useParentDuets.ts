import { useCallback, useEffect, useState } from 'react';

// «Дуэты с родителем»: родитель записывает свою партию через защищённый
// родительский раздел, ребёнок поёт вторую под её воспроизведение.

export interface ParentDuet {
  id: string;
  parentName: string; // 'Мама' / 'Папа' / 'Тётя' / другое
  songTitle: string;
  dataUrl: string;
  durationMs: number;
  createdAt: number;
}

const KEY = 'vt_parent_duets';
// Hard-cap, чтобы не упереться в квоту localStorage (5MB). Каждая партия
// в среднем ~100КБ base64 → 5 штук ≈ 500КБ, остаётся место для остального.
const MAX_ENTRIES = 5;

function load(): ParentDuet[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return raw ? (JSON.parse(raw) as ParentDuet[]) : [];
  } catch {
    return [];
  }
}

function persist(entries: ParentDuet[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KEY, JSON.stringify(entries));
    }
  } catch {
    try {
      localStorage.setItem(KEY, JSON.stringify(entries.slice(0, Math.max(1, MAX_ENTRIES - 1))));
    } catch {
      // полностью забита квота — игнорим
    }
  }
}

let _entries: ParentDuet[] = load();
const _listeners = new Set<(e: ParentDuet[]) => void>();

function emit(): void {
  const snapshot = [..._entries];
  _listeners.forEach(l => l(snapshot));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function useParentDuets() {
  const [entries, setEntries] = useState<ParentDuet[]>(_entries);

  useEffect(() => {
    _listeners.add(setEntries);
    return () => {
      _listeners.delete(setEntries);
    };
  }, []);

  const add = useCallback(
    async (blob: Blob, durationMs: number, parentName: string, songTitle: string) => {
      try {
        const dataUrl = await blobToDataUrl(blob);
        const entry: ParentDuet = {
          id: `pd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          parentName,
          songTitle,
          dataUrl,
          durationMs,
          createdAt: Date.now(),
        };
        _entries = [entry, ..._entries].slice(0, MAX_ENTRIES);
        persist(_entries);
        emit();
        return entry;
      } catch {
        return null;
      }
    },
    [],
  );

  const remove = useCallback((id: string) => {
    _entries = _entries.filter(e => e.id !== id);
    persist(_entries);
    emit();
  }, []);

  const clearAll = useCallback(() => {
    _entries = [];
    persist(_entries);
    emit();
  }, []);

  return { entries, add, remove, clearAll, max: MAX_ENTRIES };
}
