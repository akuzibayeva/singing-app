import { useEffect, useRef, useState } from 'react';
import { useUserProfile } from './useUserProfile';

// Фаза 8.1 README — «умный таймер голоса». Считаем не общее время в приложении,
// а минуты, когда микрофон реально слушает (= ребёнок активно поёт). Один
// синглтон на всё приложение — чтобы при переходе между экранами счётчик
// не сбрасывался.

export type VoiceHealthLevel = 'idle' | 'soft' | 'medium' | 'hard';

interface State {
  activeSources: number;
  secondsSinging: number;
  level: VoiceHealthLevel;
  // Какой уровень напоминания уже показали — чтобы не дёргать ребёнка
  // повторно одним и тем же сообщением.
  promptedFor: VoiceHealthLevel | null;
  // Когда отложили текущее напоминание (snooze) — даём тишину до этого момента.
  snoozeUntilMs: number | null;
}

const _state: State = {
  activeSources: 0,
  secondsSinging: 0,
  level: 'idle',
  promptedFor: null,
  snoozeUntilMs: null,
};

// Текущие пороги — обновляются хуком при изменении профиля. Тик читает отсюда,
// чтобы не таскать stale-значения через замыкание.
const _thresholds = { soft: 8, medium: 16, hard: 24, enabled: true };

const _listeners = new Set<(s: State) => void>();
let _tickHandle: ReturnType<typeof setInterval> | null = null;

function emit() {
  const snap = { ..._state };
  _listeners.forEach(l => l(snap));
}

function recomputeLevel() {
  const mins = _state.secondsSinging / 60;
  const next: VoiceHealthLevel =
    !_thresholds.enabled
      ? 'idle'
      : mins >= _thresholds.hard
        ? 'hard'
        : mins >= _thresholds.medium
          ? 'medium'
          : mins >= _thresholds.soft
            ? 'soft'
            : 'idle';
  if (next !== _state.level) {
    _state.level = next;
    // Новый уровень — сбрасываем флаг «уже показали», чтобы overlay поднялся.
    if (next !== 'idle' && _state.promptedFor !== next) {
      _state.promptedFor = null;
    }
  }
}

function ensureTick() {
  if (_tickHandle) return;
  if (typeof window === 'undefined') return;
  _tickHandle = setInterval(() => {
    if (_state.activeSources <= 0) return;
    _state.secondsSinging += 1;
    recomputeLevel();
    emit();
  }, 1000);
}

// Голые функции для подключения из «общих» микрофонных хуков. Не зависят от
// React и не требуют профиля — overlay сам поднимет тик при монтировании.
export function trackVoiceStart() {
  _state.activeSources += 1;
  ensureTick();
  emit();
}

export function trackVoiceStop() {
  _state.activeSources = Math.max(0, _state.activeSources - 1);
  emit();
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function useVoiceHealth() {
  const { profile, update } = useUserProfile();
  const [state, setState] = useState<State>(_state);
  const lastPersistedRef = useRef(0);

  useEffect(() => {
    const listener = (s: State) => setState(s);
    _listeners.add(listener);
    ensureTick();
    return () => {
      _listeners.delete(listener);
    };
  }, []);

  // Синхронизируем пороги в синглтоне с актуальным профилем.
  useEffect(() => {
    _thresholds.enabled = profile.voiceHealth.enabled;
    _thresholds.soft = profile.voiceHealth.softMin;
    _thresholds.medium = profile.voiceHealth.mediumMin;
    _thresholds.hard = profile.voiceHealth.hardMin;
    recomputeLevel();
    emit();
  }, [
    profile.voiceHealth.enabled,
    profile.voiceHealth.softMin,
    profile.voiceHealth.mediumMin,
    profile.voiceHealth.hardMin,
  ]);

  // Когда тикает новая полная минута пения — добавляем её в дневной счётчик.
  // Делаем это в эффекте, а не в коллбэке tick'а — иначе ловим stale profile.
  useEffect(() => {
    const minutes = Math.floor(state.secondsSinging / 60);
    if (minutes <= lastPersistedRef.current) return;
    lastPersistedRef.current = minutes;
    const key = todayKey();
    update({
      voiceHealth: {
        ...profile.voiceHealth,
        singMinutesByDate: {
          ...profile.voiceHealth.singMinutesByDate,
          [key]: (profile.voiceHealth.singMinutesByDate[key] ?? 0) + 1,
        },
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.secondsSinging]);

  const markPrompted = (level: VoiceHealthLevel) => {
    _state.promptedFor = level;
    emit();
  };
  const snooze = (ms: number = 90_000) => {
    _state.snoozeUntilMs = Date.now() + ms;
    _state.promptedFor = _state.level;
    emit();
  };
  const resetSession = () => {
    _state.activeSources = 0;
    _state.secondsSinging = 0;
    _state.level = 'idle';
    _state.promptedFor = null;
    _state.snoozeUntilMs = null;
    lastPersistedRef.current = 0;
    emit();
  };

  const enabled = profile.voiceHealth.enabled;
  const minutes = state.secondsSinging / 60;
  const shouldPrompt =
    enabled &&
    state.level !== 'idle' &&
    state.promptedFor !== state.level &&
    (!state.snoozeUntilMs || Date.now() >= state.snoozeUntilMs);

  return {
    enabled,
    level: enabled ? state.level : 'idle',
    minutes,
    shouldPrompt,
    markPrompted,
    snooze,
    resetSession,
  };
}
