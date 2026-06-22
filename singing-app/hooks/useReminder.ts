import { useCallback, useEffect, useState } from 'react';
import { useUserProfile } from './useUserProfile';

// Мягкое внутри-приложение напоминание вместо push-уведомлений.
// Срабатывает, когда ребёнок давно (>=2 дней) не заходил, и мы не показывали
// reminder последние REMINDER_COOLDOWN_HOURS часов.

const REMINDER_COOLDOWN_HOURS = 18;
// Не показываем при первом запуске (нужна история).
const MIN_GAP_DAYS = 2;
// Через сколько дней максимум считаем «потерян» — после этого тон меняется,
// но всё равно не упрекаем.
const MAX_GAP_DAYS_FOR_BANNER = 30;

interface ReminderPayload {
  daysSinceLast: number;
  message: string;
  cta: string;
}

function daysBetween(a: string, b: string): number {
  const da = new Date(`${a}T00:00:00`).getTime();
  const db = new Date(`${b}T00:00:00`).getTime();
  return Math.round((db - da) / 86400000);
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pickMessage(name: string, days: number): ReminderPayload {
  const who = name || 'друг';
  if (days <= 3) {
    return {
      daysSinceLast: days,
      message: `Привет, ${who}! Соскучилась по тебе. Споём вместе?`,
      cta: 'Споём! 🎤',
    };
  }
  if (days <= 7) {
    return {
      daysSinceLast: days,
      message: `${who}, давно тебя не было! Голос ждёт музыки.`,
      cta: 'Я готов!',
    };
  }
  return {
    daysSinceLast: days,
    message: `Привет, ${who}! Так давно не пели — давай начнём заново вместе?`,
    cta: 'Поехали! 🚀',
  };
}

export function useReminder() {
  const { profile, update } = useUserProfile();
  const [reminder, setReminder] = useState<ReminderPayload | null>(null);

  useEffect(() => {
    if (!profile.onboarded || !profile.lastPracticeDate) {
      // Новенький — пусть пощупает приложение, не лезем.
      return;
    }
    const days = daysBetween(profile.lastPracticeDate, todayKey());
    if (days < MIN_GAP_DAYS || days > MAX_GAP_DAYS_FOR_BANNER) return;

    if (profile.lastReminderShownAt) {
      const hoursSince =
        (Date.now() - new Date(profile.lastReminderShownAt).getTime()) / 3600000;
      if (hoursSince < REMINDER_COOLDOWN_HOURS) return;
    }

    setReminder(pickMessage(profile.name, days));
  }, [profile.onboarded, profile.lastPracticeDate, profile.lastReminderShownAt, profile.name]);

  const dismiss = useCallback(() => {
    update({ lastReminderShownAt: new Date().toISOString() });
    setReminder(null);
  }, [update]);

  return { reminder, dismiss };
}
