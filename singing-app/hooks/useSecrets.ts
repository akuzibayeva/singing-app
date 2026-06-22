import { useEffect, useRef, useState } from 'react';
import { SECRETS } from '@/constants/secrets';
import { useUserProfile } from './useUserProfile';

// Фаза 5.5 README. Хук монтируется на главной карте — на каждое изменение
// профиля прогоняет все условия секретов. Открытые добавляются в
// profile.secretsUnlocked + начисляются «нотки». Возвращает «свежеоткрытый»
// секрет, чтобы UI мог показать всплывашку «Секрет открыт!».

export function useSecrets() {
  const { profile, update } = useUserProfile();
  const [justUnlocked, setJustUnlocked] = useState<string | null>(null);
  // Защита от дабл-удвоения reward: запоминаем что уже выдали в этой сессии.
  const grantedRef = useRef<Set<string>>(new Set(profile.secretsUnlocked));

  useEffect(() => {
    const now = new Date();
    const newlyOpened: string[] = [];
    let totalReward = 0;
    for (const s of SECRETS) {
      if (grantedRef.current.has(s.id)) continue;
      if (s.isUnlocked(profile, now)) {
        grantedRef.current.add(s.id);
        newlyOpened.push(s.id);
        totalReward += s.reward;
      }
    }
    if (newlyOpened.length === 0) return;
    update({
      secretsUnlocked: [...new Set([...profile.secretsUnlocked, ...newlyOpened])],
      coins: profile.coins + totalReward,
    });
    // Показываем последний открытый — несколько за один тик маловероятны,
    // а очередь усложнила бы UI.
    setJustUnlocked(newlyOpened[newlyOpened.length - 1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    profile.bestLongNoteSec,
    profile.stats.hitsByMidi,
    profile.stickers.length,
    profile.coins,
    profile.streakDays,
    profile.inventory.length,
  ]);

  const dismiss = () => setJustUnlocked(null);

  return { justUnlocked, dismiss, all: SECRETS, unlocked: profile.secretsUnlocked };
}
