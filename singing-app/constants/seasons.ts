// Фаза 5.1 README — сезонные события. Без новых ассетов: тема = эмодзи +
// акцентные цвета + сезонный стикер. Каждое окно активно по месяцу/диапазону
// дат; праздники имеют приоритет над «обычным» сезоном.

export interface SeasonDef {
  id: string;
  emoji: string;
  name: string;
  // Сообщение от маскота при открытии в активный период.
  greeting: string;
  accent: string;       // основной цвет акцента
  accentSoft: string;   // полупрозрачная версия для фонов
  // Стикер, который получает ребёнок при первом заходе во время сезона.
  stickerId: string;
  priority: number;     // выше = приоритет (праздник побеждает сезон)
  // Возвращает true, если сегодня внутри сезонного окна.
  isActive(today: Date): boolean;
}

function monthRange(months: number[]): (d: Date) => boolean {
  return d => months.includes(d.getMonth());
}

function dateRange(fromMonth: number, fromDay: number, toMonth: number, toDay: number) {
  return (d: Date) => {
    const m = d.getMonth();
    const day = d.getDate();
    // Поддерживаем wraparound (например, 28 дек → 5 янв).
    if (fromMonth < toMonth || (fromMonth === toMonth && fromDay <= toDay)) {
      if (m < fromMonth || m > toMonth) return false;
      if (m === fromMonth && day < fromDay) return false;
      if (m === toMonth && day > toDay) return false;
      return true;
    }
    // wraparound — fromMonth > toMonth
    if (m > fromMonth || (m === fromMonth && day >= fromDay)) return true;
    if (m < toMonth || (m === toMonth && day <= toDay)) return true;
    return false;
  };
}

export const SEASONS: SeasonDef[] = [
  // Сезоны (приоритет 1)
  {
    id: 'winter',
    emoji: '❄️',
    name: 'Зима',
    greeting: 'Зима пришла! Споём согревающую песенку?',
    accent: '#5DADE2',
    accentSoft: '#5DADE233',
    stickerId: 'season-winter',
    priority: 1,
    isActive: monthRange([11, 0, 1]),
  },
  {
    id: 'spring',
    emoji: '🌸',
    name: 'Весна',
    greeting: 'Весна! Голос звучит как пение птиц.',
    accent: '#F1948A',
    accentSoft: '#F1948A33',
    stickerId: 'season-spring',
    priority: 1,
    isActive: monthRange([2, 3, 4]),
  },
  {
    id: 'summer',
    emoji: '☀',
    name: 'Лето',
    greeting: 'Лето! Время громких песен и приключений.',
    accent: '#F4D03F',
    accentSoft: '#F4D03F33',
    stickerId: 'season-summer',
    priority: 1,
    isActive: monthRange([5, 6, 7]),
  },
  {
    id: 'autumn',
    emoji: '🍂',
    name: 'Осень',
    greeting: 'Осень. Послушаем, как шуршат листья?',
    accent: '#E67E22',
    accentSoft: '#E67E2233',
    stickerId: 'season-autumn',
    priority: 1,
    isActive: monthRange([8, 9, 10]),
  },
  // Праздники (приоритет 2 — побеждают сезон)
  {
    id: 'newyear',
    emoji: '🎄',
    name: 'Новый год',
    greeting: 'С наступающим! Спой ёлочке песню!',
    accent: '#2ECC71',
    accentSoft: '#2ECC7144',
    stickerId: 'season-newyear',
    priority: 2,
    isActive: dateRange(11, 25, 0, 8),
  },
  {
    id: 'navruz',
    emoji: '🌷',
    name: 'Навруз',
    greeting: 'Навруз — праздник весны! Попой народные мелодии.',
    accent: '#27AE60',
    accentSoft: '#27AE6044',
    stickerId: 'season-navruz',
    priority: 2,
    isActive: dateRange(2, 19, 2, 23),
  },
  {
    id: 'mothersday',
    emoji: '🌷',
    name: '8 марта',
    greeting: 'Спой песню для мамы и бабушки!',
    accent: '#E91E63',
    accentSoft: '#E91E6344',
    stickerId: 'season-mothersday',
    priority: 2,
    isActive: dateRange(2, 5, 2, 10),
  },
];

export function activeSeason(today: Date = new Date()): SeasonDef | null {
  // Берём активный с наивысшим priority. Если несколько с одним priority —
  // первый по списку.
  const candidates = SEASONS.filter(s => s.isActive(today));
  if (!candidates.length) return null;
  return [...candidates].sort((a, b) => b.priority - a.priority)[0];
}

// Дни до начала следующего сезона/праздника (для текста "До зимы X дней").
export function daysUntilNext(today: Date = new Date()): { season: SeasonDef; days: number } | null {
  for (let i = 1; i <= 366; i++) {
    const probe = new Date(today);
    probe.setDate(today.getDate() + i);
    const s = activeSeason(probe);
    const cur = activeSeason(today);
    if (s && s.id !== cur?.id) {
      return { season: s, days: i };
    }
  }
  return null;
}
