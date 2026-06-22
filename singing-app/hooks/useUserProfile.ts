import { useState } from 'react';
import type { MascotType } from '@/constants/mascots';

export interface VocalRange {
  lowMidi: number;
  highMidi: number;
  testedAt: string;
}

export interface PracticeStats {
  notesAttempted: number;
  notesHit: number;
  minutesByDate: Record<string, number>;
  hitsByMidi: Record<number, { hit: number; miss: number }>;
}

// Настройки и счётчики «здоровья голоса» (Фаза 8 в README).
// singMinutesByDate — отдельная метрика «активного пения» (микрофон слушает),
// в отличие от minutesByDate, который считает время уроков целиком.
export interface VoiceHealthState {
  enabled: boolean;
  softMin: number;
  mediumMin: number;
  hardMin: number;
  postureEnabled: boolean;
  postureShownCount: number;
  warmupEnabled: boolean;
  singMinutesByDate: Record<string, number>;
}

// Что надето на маскоте (Фаза 5.3). По одному элементу на категорию.
// Значения — id предмета из constants/shop.ts; null = ничего не надето.
export interface EquippedItems {
  hat: string | null;
  accessory: string | null;
  badge: string | null;
}

// Ежедневный «слот» квестов (Фаза 5.2). При смене даты пересоздаётся,
// baseline фиксирует значения профиля в начале дня, чтобы прогресс
// был «сегодняшний», а не за всё время.
export interface DailyQuestsState {
  date: string;
  questIds: string[];
  doneIds: string[];
  // Срез profile-полей на момент создания слота. Каждый квест сравнивает
  // текущий profile с этим срезом, чтобы понять, есть ли прогресс именно сегодня.
  baseline: {
    lessonsCount: number;
    totalStars: number;
    bestLongNoteSec: number;
    stickers: string[];
    notesAttempted: number;
    notesHit: number;
  };
  // Награды за все 3 квеста уже выданы? Чтобы не выдавать повторно.
  bonusClaimed: boolean;
}

export interface UserProfile {
  name: string;
  level: 1 | 2 | 3 | 4;
  onboarded: boolean;
  // null до выбора маскота на онбординге; для старых профилей форсим redirect.
  mascotType: MascotType | null;
  lessonsCompleted: string[];
  totalStars: number;
  streakDays: number;
  lastPracticeDate: string | null;
  stickers: string[];
  voiceEnabled: boolean;
  vocalRange: VocalRange | null;
  stats: PracticeStats;
  // Когда последний раз показывали in-app reminder. Чтобы не спамить
  // при каждом заходе. ISO-строка либо null.
  lastReminderShownAt: string | null;
  voiceHealth: VoiceHealthState;
  // Личный рекорд удержания одной ноты (Фаза 1.5). Хранится в десятых секунды.
  bestLongNoteSec: number;
  // Валюта «нотки» (Фаза 5.2/5.3) — зарабатывается за квесты, тратится в магазине.
  coins: number;
  // Купленные в магазине предметы (id из constants/shop.ts).
  inventory: string[];
  // Надетые предметы — отображаются как слои поверх маскота.
  equipped: EquippedItems;
  // Состояние ежедневных квестов. null до первого захода в /quests.
  dailyQuests: DailyQuestsState | null;
  // Был ли уже выдан стартовый подарок «нотки» — иначе будет выдаваться
  // каждый раз при входе в магазин.
  welcomeBonusClaimed: boolean;
  // Открытые «секретные» достижения (Фаза 5.5). Это отдельная коллекция от
  // stickers — секреты прячутся за условиями экспериментирования, а не за
  // прохождением экранов.
  secretsUnlocked: string[];
  // Какие страны посетил (Фаза 9.3) — для коллекции флагов и счёта пройденных.
  visitedCountries: string[];
  // Прогресс по сюжетному режиму (Фаза 9.1). -1 = не начат, 0..6 = текущая
  // глава (вернётся к ней при возврате), 7 = завершён.
  storyProgress: number;
  // Какие сказки прошли (Фаза 9.2).
  tellTalesDone: string[];
  // Какие инструменты послушал в энциклопедии (Фаза 3.3). Хранится по id из
  // constants/instruments.ts, чтобы выдать стикер за коллекцию всех 6.
  instrumentsHeard: string[];
  // Какие мини-истории-интро уже видели (Фаза 3.1). Показываются перед
  // экранами уроков ОДИН РАЗ — потом не повторяются.
  seenIntros: string[];
  // Глобальное включение/выключение интро. Управляется из родительского
  // раздела. По умолчанию включено, потому что это вау-момент для первого
  // знакомства.
  introsEnabled: boolean;
  // Какие жанры открыл в /genres (Фаза 3.2). Хранится по id из constants/genres.ts.
  // По первому заходу: выдаётся бесплатно костюм-шляпа жанра + стикер.
  visitedGenres: string[];
  // Распознанное настроение по голосу за сегодня (Фаза 2.5). null если ещё
  // не делали распевку сегодня. Используется для рекомендательного баннера
  // на главной карте. Mood='normal' не показываем (это «без особенностей»).
  moodToday: { date: string; mood: 'calm' | 'energetic' | 'normal' } | null;
  // Тихий режим (Фаза 7.1) — тёмно-фиолетовая палитра + тише голос маскота.
  // Все экраны остаются доступны (вариант Б). Включается тумблером в шапке
  // или мягким промптом после 20:00 (раз в день).
  quietMode: boolean;
  // Дата последнего автопромпта тихого режима, чтобы не показывать его
  // повторно в один день. ISO YYYY-MM-DD.
  quietModePromptedAt: string | null;
  // Сколько раз закончил режим концерта (Фаза 7.3) — для стикера и счётчика
  // на плитке карты.
  concertCompletions: number;
  // Сколько раз играл в дуэль с другом (Фаза 7.5) — для стикера и счётчика.
  duelGamesPlayed: number;
  // Семейная группа (Фаза 4.1) — локально, без сервера. Список членов семьи
  // с их аватаром (emoji-id) и подписью. Используется в «стене славы» как
  // авторы голосовых реакций и в «вызове тёте» для подписи второго игрока.
  familyMembers: Array<{ id: string; name: string; avatarId: string }>;
  // Сколько раз записал видео (Фаза 6.1). Только счётчик — сами файлы в
  // localStorage не лежат (тяжёлые), ребёнок их скачивает на устройство.
  videoRecordingsCount: number;
  // Сколько мини-клипов (PNG-карточек) сохранил (Фаза 6.2).
  miniClipsCount: number;
  // Конкретный voiceURI из window.speechSynthesis.getVoices() для TTS
  // маскота. null = автовыбор (предпочесть качественный русский голос).
  // Настройка из родительского раздела — позволяет уйти с «робота» Yuri.
  ttsVoiceURI: string | null;
  // Цветовая тема главной карты. 'light' — нежно-голубая палитра, 'dark' —
  // фиолетово-чёрная (как было). Переключается из модала профиля.
  theme: 'dark' | 'light';
}

const KEY = 'vt_profile';

const DEFAULT_VOICE_HEALTH: VoiceHealthState = {
  enabled: true,
  // Мягче, чем 10/20/30 из README, потому что эти минуты считаются по
  // активному пению, а не общему времени экрана.
  softMin: 8,
  mediumMin: 16,
  hardMin: 24,
  postureEnabled: true,
  postureShownCount: 0,
  warmupEnabled: true,
  singMinutesByDate: {},
};

const DEFAULT: UserProfile = {
  name: '',
  level: 1,
  onboarded: false,
  mascotType: null,
  lessonsCompleted: [],
  totalStars: 0,
  streakDays: 0,
  lastPracticeDate: null,
  stickers: [],
  voiceEnabled: true,
  vocalRange: null,
  stats: { notesAttempted: 0, notesHit: 0, minutesByDate: {}, hitsByMidi: {} },
  lastReminderShownAt: null,
  voiceHealth: DEFAULT_VOICE_HEALTH,
  bestLongNoteSec: 0,
  coins: 0,
  inventory: [],
  equipped: { hat: null, accessory: null, badge: null },
  dailyQuests: null,
  welcomeBonusClaimed: false,
  secretsUnlocked: [],
  visitedCountries: [],
  storyProgress: -1,
  tellTalesDone: [],
  instrumentsHeard: [],
  seenIntros: [],
  introsEnabled: true,
  visitedGenres: [],
  moodToday: null,
  quietMode: false,
  quietModePromptedAt: null,
  concertCompletions: 0,
  duelGamesPlayed: 0,
  familyMembers: [],
  videoRecordingsCount: 0,
  miniClipsCount: 0,
  ttsVoiceURI: null,
  theme: 'dark',
};

function load(): UserProfile {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!raw) return { ...DEFAULT };
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    // Мёрджим вложенный voiceHealth, иначе старые профили без поля упадут.
    return {
      ...DEFAULT,
      ...parsed,
      voiceHealth: { ...DEFAULT_VOICE_HEALTH, ...(parsed.voiceHealth ?? {}) },
      // Старые профили без equipped не должны падать при чтении inventory.
      equipped: { ...DEFAULT.equipped, ...(parsed.equipped ?? {}) },
    };
  } catch {
    return { ...DEFAULT };
  }
}

function persist(p: UserProfile): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(p));
  } catch {}
}

// Module-level singleton so all hook instances share the same state
let _profile = load();
const _listeners = new Set<(p: UserProfile) => void>();

export function useUserProfile() {
  const [profile, setProfile] = useState<UserProfile>(_profile);

  const update = (partial: Partial<UserProfile>) => {
    _profile = { ..._profile, ...partial };
    persist(_profile);
    const next = { ..._profile };
    _listeners.forEach(l => l(next));
    setProfile(next);
  };

  const reset = () => {
    _profile = { ...DEFAULT };
    persist(_profile);
    const next = { ..._profile };
    _listeners.forEach(l => l(next));
    setProfile(next);
  };

  return { profile, update, reset };
}
