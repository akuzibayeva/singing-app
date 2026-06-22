import { useCallback, useEffect, useState } from 'react';

// «Мои песни» — записи студии, переживающие перезагрузку.
// Хранение: base64 dataURL в localStorage. Лимит — последние N штук,
// иначе быстро упрёмся в 5MB квоту localStorage.

// Фаза 4.2 — реакция члена семьи на запись ребёнка. Голосовое сообщение
// длиной до 10 секунд, base64. Чтобы не раздувать localStorage, держим
// небольшие реакции (типичный объём ≤ 30КБ за 10 сек MP3 при 128kbps).
export interface FamilyReaction {
  id: string;
  memberId: string; // id из profile.familyMembers
  dataUrl: string;
  durationMs: number;
  createdAt: number;
}

export interface StudioRecording {
  id: string;
  dataUrl: string;
  durationMs: number;
  createdAt: number;
  // Опциональное название — для будущего редактирования. Пока неиспользуется.
  name?: string;
  // Фаза 4.2 — отмечена ребёнком как «показать семье». Стена славы фильтрует
  // только такие записи.
  forFamily?: boolean;
  // Голосовые «лайки» от членов семьи, по порядку записи.
  reactions?: FamilyReaction[];
}

const KEY = 'vt_studio_recordings';
// При размере типичной MP3 ~80КБ × 1.37 base64 = ~110КБ за запись.
// 10 записей ≈ 1.1МБ — комфортно вписывается в квоту.
const MAX_ENTRIES = 10;

function load(): StudioRecording[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return raw ? (JSON.parse(raw) as StudioRecording[]) : [];
  } catch {
    return [];
  }
}

function persist(entries: StudioRecording[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KEY, JSON.stringify(entries));
    }
  } catch {
    // Квота переполнена — отбрасываем самые старые и пробуем ещё раз.
    try {
      const trimmed = entries.slice(0, Math.max(1, MAX_ENTRIES - 2));
      localStorage.setItem(KEY, JSON.stringify(trimmed));
    } catch {
      // Совсем не получилось — игнорим, иначе сломается UI студии.
    }
  }
}

let _entries: StudioRecording[] = load();
const _listeners = new Set<(e: StudioRecording[]) => void>();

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

export function useStudioRecordings() {
  const [entries, setEntries] = useState<StudioRecording[]>(_entries);

  useEffect(() => {
    _listeners.add(setEntries);
    return () => {
      _listeners.delete(setEntries);
    };
  }, []);

  const add = useCallback(async (blob: Blob, durationMs: number, name?: string) => {
    try {
      const dataUrl = await blobToDataUrl(blob);
      const entry: StudioRecording = {
        id: `studio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        dataUrl,
        durationMs,
        createdAt: Date.now(),
        name,
      };
      _entries = [entry, ..._entries].slice(0, MAX_ENTRIES);
      persist(_entries);
      emit();
      return entry;
    } catch {
      return null;
    }
  }, []);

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

  // Фаза 4.2 — переключатель «показать семье». Не перезаписываем reactions,
  // если случайно повторно открыли стену славы.
  const toggleForFamily = useCallback((id: string) => {
    _entries = _entries.map(e =>
      e.id === id ? { ...e, forFamily: !e.forFamily } : e,
    );
    persist(_entries);
    emit();
  }, []);

  // Добавить голосовую реакцию к записи. Глушим если запись не найдена.
  const addReaction = useCallback(
    async (recordingId: string, memberId: string, blob: Blob, durationMs: number) => {
      try {
        const dataUrl = await blobToDataUrl(blob);
        const reaction: FamilyReaction = {
          id: `react-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          memberId,
          dataUrl,
          durationMs,
          createdAt: Date.now(),
        };
        _entries = _entries.map(e =>
          e.id === recordingId
            ? { ...e, reactions: [...(e.reactions ?? []), reaction] }
            : e,
        );
        persist(_entries);
        emit();
        return reaction;
      } catch {
        return null;
      }
    },
    [],
  );

  return { entries, add, remove, clearAll, max: MAX_ENTRIES, toggleForFamily, addReaction };
}
