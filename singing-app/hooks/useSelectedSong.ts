import { useEffect, useState } from 'react';
import { getSong, SONGS } from '@/constants/songs';

let currentId = SONGS[0].id;
const listeners = new Set<(id: string) => void>();

export function useSelectedSong() {
  const [id, setId] = useState(currentId);

  useEffect(() => {
    const sub = (next: string) => setId(next);
    listeners.add(sub);
    if (id !== currentId) setId(currentId);
    return () => {
      listeners.delete(sub);
    };
  }, [id]);

  const select = (next: string) => {
    currentId = next;
    listeners.forEach(l => l(next));
  };

  return { song: getSong(id), select };
}
