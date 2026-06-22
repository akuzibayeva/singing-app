import { useEffect, useMemo } from 'react';
import { activeSeason, daysUntilNext } from '@/constants/seasons';
import { useUserProfile } from './useUserProfile';

// Фаза 5.1 README. Хук:
// - вычисляет текущий активный сезон и обратный отсчёт до следующего
// - при первом заходе в активный сезон выдаёт сезонный стикер автоматически

export function useSeason() {
  const { profile, update } = useUserProfile();

  const today = useMemo(() => new Date(), []);
  const season = useMemo(() => activeSeason(today), [today]);
  const next = useMemo(() => daysUntilNext(today), [today]);

  useEffect(() => {
    if (!season) return;
    if (profile.stickers.includes(season.stickerId)) return;
    update({ stickers: [...profile.stickers, season.stickerId] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [season?.id]);

  return { season, next };
}
