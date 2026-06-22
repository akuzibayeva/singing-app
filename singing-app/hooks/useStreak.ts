import { useCallback } from 'react';
import { useUserProfile } from './useUserProfile';

function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function diffDays(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const da = new Date(ay, am - 1, ad).getTime();
  const db = new Date(by, bm - 1, bd).getTime();
  return Math.round((da - db) / (1000 * 60 * 60 * 24));
}

export function useStreak() {
  const { profile, update } = useUserProfile();

  const recordPractice = useCallback(() => {
    const today = todayKey();
    const last = profile.lastPracticeDate;

    if (last === today) return profile.streakDays;

    let nextStreak = 1;
    if (last) {
      const days = diffDays(today, last);
      if (days === 1) nextStreak = profile.streakDays + 1;
      else if (days === 0) nextStreak = profile.streakDays;
    }
    update({ lastPracticeDate: today, streakDays: nextStreak });
    return nextStreak;
  }, [profile.lastPracticeDate, profile.streakDays, update]);

  const today = todayKey();
  const last = profile.lastPracticeDate;
  const isActiveToday = last === today;
  const expired = last ? diffDays(today, last) > 1 : true;
  const displayStreak = expired && !isActiveToday ? 0 : profile.streakDays;

  return {
    streak: displayStreak,
    isActiveToday,
    recordPractice,
  };
}
