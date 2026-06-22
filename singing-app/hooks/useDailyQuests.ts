import { useEffect, useMemo } from 'react';
import {
  ALL_DONE_BONUS,
  getQuest,
  pickDailyQuestIds,
  QUESTS,
} from '@/constants/quests';
import { useUserProfile, type DailyQuestsState } from './useUserProfile';

// Фаза 5.2 README — ежедневные квесты. Хук создаёт/освежает слот квестов
// при смене даты и постоянно сравнивает текущий профиль с baseline, выдавая
// «нотки» когда квест сегодня выполнен.

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function emptyBaseline(): DailyQuestsState['baseline'] {
  return {
    lessonsCount: 0,
    totalStars: 0,
    bestLongNoteSec: 0,
    stickers: [],
    notesAttempted: 0,
    notesHit: 0,
  };
}

export function useDailyQuests() {
  const { profile, update } = useUserProfile();

  // 1) Создаём/обновляем слот при смене даты или при первом заходе.
  useEffect(() => {
    const today = todayKey();
    if (profile.dailyQuests?.date === today) return;
    // baseline берём из ТЕКУЩЕГО профиля — всё, что сделано раньше, не считается за «сегодня».
    const baseline: DailyQuestsState['baseline'] = {
      lessonsCount: profile.lessonsCompleted.length,
      totalStars: profile.totalStars,
      bestLongNoteSec: profile.bestLongNoteSec,
      stickers: [...profile.stickers],
      notesAttempted: profile.stats.notesAttempted,
      notesHit: profile.stats.notesHit,
    };
    const questIds = pickDailyQuestIds(today);
    update({
      dailyQuests: {
        date: today,
        questIds,
        doneIds: [],
        baseline,
        bonusClaimed: false,
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.dailyQuests?.date]);

  // 2) Проверяем прогресс. Если квест выполнен и ещё не выдан reward — выдаём.
  useEffect(() => {
    const slot = profile.dailyQuests;
    if (!slot) return;
    const newlyDone: string[] = [];
    let rewardSum = 0;
    for (const id of slot.questIds) {
      if (slot.doneIds.includes(id)) continue;
      const q = getQuest(id);
      if (!q) continue;
      if (q.isDone(profile, slot.baseline)) {
        newlyDone.push(id);
        rewardSum += q.reward;
      }
    }
    const allDoneNow = newlyDone.length + slot.doneIds.length >= slot.questIds.length;
    const bonus = allDoneNow && !slot.bonusClaimed ? ALL_DONE_BONUS : 0;
    if (newlyDone.length === 0 && bonus === 0) return;
    update({
      coins: profile.coins + rewardSum + bonus,
      dailyQuests: {
        ...slot,
        doneIds: [...slot.doneIds, ...newlyDone],
        bonusClaimed: slot.bonusClaimed || allDoneNow,
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    profile.lessonsCompleted.length,
    profile.totalStars,
    profile.bestLongNoteSec,
    profile.stickers.length,
    profile.stats.notesAttempted,
    profile.stats.notesHit,
    profile.voiceHealth.singMinutesByDate,
    profile.dailyQuests?.questIds.join(','),
  ]);

  const slot = profile.dailyQuests;
  const quests = useMemo(() => {
    if (!slot) return [];
    return slot.questIds
      .map(id => QUESTS.find(q => q.id === id))
      .filter((q): q is NonNullable<typeof q> => !!q)
      .map(q => ({
        ...q,
        done: slot.doneIds.includes(q.id),
      }));
  }, [slot]);

  const doneCount = slot ? slot.doneIds.length : 0;
  const totalCount = slot ? slot.questIds.length : 0;
  const allDone = totalCount > 0 && doneCount >= totalCount;

  return { quests, doneCount, totalCount, allDone, slot };
}
