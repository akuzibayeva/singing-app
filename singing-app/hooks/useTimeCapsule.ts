import { useCallback, useEffect, useState } from 'react';

// «Капсула времени»: одна запись в месяц. Складываем автоматически,
// когда ребёнок в первый раз за календарный месяц нажмёт «стоп» в студии.
// Через 3/6/12 месяцев можно послушать, как пел раньше.

export interface CapsuleEntry {
  id: string;
  month: string; // 'YYYY-MM'
  dataUrl: string; // base64 (data:audio/mpeg;base64,...) — чтобы пережить перезагрузку
  durationMs: number;
  createdAt: number;
  // Опционально: id песни / название, если запись связана с конкретной.
  songTitle?: string;
}

const KEY = 'vt_capsule';

function load(): CapsuleEntry[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return raw ? (JSON.parse(raw) as CapsuleEntry[]) : [];
  } catch {
    return [];
  }
}

function persist(entries: CapsuleEntry[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KEY, JSON.stringify(entries));
    }
  } catch {
    // Квота localStorage может закончиться — игнорируем, иначе сломается студия.
  }
}

// Module-level singleton — чтобы все экраны видели одно и то же состояние.
let _entries: CapsuleEntry[] = load();
const _listeners = new Set<(e: CapsuleEntry[]) => void>();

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

function monthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function useTimeCapsule() {
  const [entries, setEntries] = useState<CapsuleEntry[]>(_entries);

  useEffect(() => {
    _listeners.add(setEntries);
    return () => {
      _listeners.delete(setEntries);
    };
  }, []);

  const addIfFirstThisMonth = useCallback(
    async (blob: Blob, durationMs: number, songTitle?: string) => {
      const month = monthKey();
      if (_entries.some(e => e.month === month)) return false;
      try {
        const dataUrl = await blobToDataUrl(blob);
        const entry: CapsuleEntry = {
          id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          month,
          dataUrl,
          durationMs,
          createdAt: Date.now(),
          songTitle,
        };
        // Сортируем сразу — новые в начале.
        _entries = [entry, ..._entries];
        persist(_entries);
        emit();
        return true;
      } catch {
        return false;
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

  return { entries, addIfFirstThisMonth, remove, clearAll };
}
