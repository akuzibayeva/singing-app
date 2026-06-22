import { useEffect, useRef, useState } from 'react';
import { Redirect, router } from 'expo-router';
import { Animated, Easing, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useStreak } from '@/hooks/useStreak';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useReminder } from '@/hooks/useReminder';
import { useDailyQuests } from '@/hooks/useDailyQuests';
import { useSeason } from '@/hooks/useSeason';
import { useSecrets } from '@/hooks/useSecrets';
import { getSecret } from '@/constants/secrets';
import { Mascot } from '@/components/Mascot';
import { getLevelDef } from '@/constants/levels';
import { STICKERS } from '@/constants/stickers';
import { getMascot } from '@/constants/mascots';

// Русское склонение «1 день / 2 дня / 5 дней» — стандартное правило для ru.
function pluralDays(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'дня';
  return 'дней';
}

interface Island {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  color: string;
  href: string;
  unlocked: boolean;
  done?: boolean;
  badge?: string;
}

export default function HomeScreen() {
  const { profile } = useUserProfile();
  if (!profile.onboarded) return <Redirect href={'/welcome' as any} />;
  // Старые профили без маскота — форсим выбор. Без него ломается персонализация.
  if (!profile.mascotType) return <Redirect href={'/onboard-mascot' as any} />;
  return <Map />;
}

// Фаза 2.5: тихая рекомендация на основе сегодняшнего mood. Сообщения
// сформулированы как ПРЕДЛОЖЕНИЯ — никаких «ты грустный» / «ты вялый».
const MOOD_BANNERS: Record<'calm' | 'energetic', {
  emoji: string;
  text: string;
  cta: string;
  href: string;
  accent: string;
}> = {
  calm: {
    emoji: '🌿',
    text: 'Сегодня хочется чего-то спокойного?',
    cta: 'Попробуй медитацию',
    href: '/nature',
    accent: '#27AE60',
  },
  energetic: {
    emoji: '⭐',
    text: 'Сегодня много энергии!',
    cta: 'Лови ноту голосом',
    href: '/catch-game',
    accent: '#F39C12',
  },
};

function Map() {
  const { profile, update, reset } = useUserProfile();
  const { streak } = useStreak();
  const voice = useMascotVoice();
  const { reminder, dismiss: dismissReminder } = useReminder();
  const [moodBannerDismissed, setMoodBannerDismissed] = useState(false);
  const [quietPromptOpen, setQuietPromptOpen] = useState(false);

  // Фаза 7.1 — однократное мягкое предложение «уже вечер, перейдём в тихий?».
  // Срабатывает после 20:00, только если режим ещё не активен и сегодня
  // мы это не предлагали (quietModePromptedAt).
  useEffect(() => {
    const now = new Date();
    if (now.getHours() < 20) return;
    if (profile.quietMode) return;
    const today = now.toISOString().slice(0, 10);
    if (profile.quietModePromptedAt === today) return;
    // Помечаем «сегодня уже спросили» — сразу при показе, чтобы пере-рендеры
    // не дёргали модал заново.
    update({ quietModePromptedAt: today });
    setQuietPromptOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Хук монтируется здесь, чтобы при любом изменении профиля (новый стикер,
  // увеличенный bestLongNoteSec) тут же подтянуть прогресс квестов и выдать
  // нотки — даже если ребёнок не заходил в сам экран /quests.
  const dailyQuests = useDailyQuests();
  const { season, next } = useSeason();
  const secrets = useSecrets();
  const secretInfo = secrets.justUnlocked ? getSecret(secrets.justUnlocked) : null;

  // Маскот озвучивает «Секрет!» один раз на каждый показ — это важный
  // вау-момент из README: «Ого! Ты открыла секрет!».
  const secretSpokenRef = useRef<string | null>(null);
  useEffect(() => {
    if (!secrets.justUnlocked || !secretInfo) return;
    if (secretSpokenRef.current === secrets.justUnlocked) return;
    secretSpokenRef.current = secrets.justUnlocked;
    const t = setTimeout(
      () => voice.speak(`Ого! Ты открыл секрет: ${secretInfo.name}!`, { rate: 0.95, pitch: 1.25 }),
      300,
    );
    return () => clearTimeout(t);
  }, [secrets.justUnlocked, secretInfo, voice]);
  const levelDef = getLevelDef(profile.level);
  const lessonId = levelDef.lesson1.id;
  const lessonDone = profile.lessonsCompleted.includes(lessonId);
  const greetedRef = useRef(false);
  const reminderSpokenRef = useRef(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Когда reminder появляется впервые — маскот озвучивает сообщение голосом.
  // Делаем это ОТДЕЛЬНО от приветствия, иначе они будут перебивать друг друга.
  useEffect(() => {
    if (!reminder || reminderSpokenRef.current) return;
    reminderSpokenRef.current = true;
    // Чуть позже приветствия, чтобы не накладывались.
    const t = setTimeout(() => voice.speak(reminder.message, { rate: 0.95 }), 1100);
    return () => clearTimeout(t);
  }, [reminder, voice]);

  // Открыть «карточку профиля»: маскот вслух называет имя, уровень, очки.
  // Раньше тап на 👤 сразу запускал confirm — это пугало детей, не понимающих
  // что произойдёт. Теперь сначала показываем профиль, выйти — отдельной кнопкой.
  const openProfile = () => {
    setProfileOpen(true);
    const mascotName = getMascot(profile.mascotType).name;
    const text =
      `Это ты, ${profile.name}! Твой друг — ${mascotName}.` +
      ` У тебя ${profile.totalStars} звёзд, и ты занимаешься ${streak} дней подряд.`;
    voice.speak(text);
  };

  const handleLogout = () => {
    voice.stop();
    reset();
    router.replace('/welcome' as any);
  };

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    // Без setTimeout — iPhone Safari теряет user-gesture при задержке.
    const tip = lessonDone
      ? `Привет, ${profile.name}! Что выберем сегодня?`
      : `Привет, ${profile.name}! Давай начнём с урока.`;
    voice.speak(tip, { rate: 0.95 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.supported]);

  // Через 10 дней предлагаем пере-замер: голос ребёнка быстро растёт,
  // старый диапазон перестаёт подходить и песни звучат «не туда».
  useEffect(() => {
    if (!profile.vocalRange || typeof window === 'undefined') return;
    const ageDays =
      (Date.now() - new Date(profile.vocalRange.testedAt).getTime()) / 86400000;
    if (ageDays < 10) return;
    // Не спамим — один раз за заход.
    const t = setTimeout(() => {
      const yes = window.confirm?.(
        'Голос мог вырасти за это время! Перепроверим диапазон? (1 минута)',
      );
      if (yes) router.push('/voice-range' as any);
    }, 1500);
    return () => clearTimeout(t);
  }, []);

  const islands: Island[] = [
    {
      id: 'voice-range',
      emoji: profile.vocalRange ? '✓' : '🎤',
      title: 'Тест голоса',
      subtitle: profile.vocalRange
        ? 'Пройди ещё раз через 10 дней'
        : 'Узнай свой диапазон',
      color: '#3498DB',
      href: '/voice-range',
      unlocked: true,
      done: !!profile.vocalRange,
    },
    {
      id: 'lesson',
      emoji: levelDef.emoji,
      title: lessonDone ? 'Повторить урок' : 'Урок 1',
      subtitle: levelDef.lesson1.subtitle,
      color: levelDef.color,
      href: '/lesson',
      unlocked: true,
      done: lessonDone,
      badge: lessonDone ? '⭐' : 'Старт',
    },
    {
      id: 'repeat',
      emoji: '🎵',
      title: 'Повтори за мной',
      subtitle: 'Запомни и спой мелодию',
      color: '#9B59B6',
      href: '/repeat-game',
      unlocked: lessonDone,
      done: profile.stickers.includes('repeat-3'),
    },
    {
      id: 'breathing',
      emoji: '🌬',
      title: 'Дыхание',
      subtitle: 'Шарик и свечи',
      color: '#1ABC9C',
      href: '/breathing',
      unlocked: true,
      done: profile.stickers.includes('breathing'),
    },
    {
      id: 'warmup',
      emoji: '🔥',
      title: 'Разогрев',
      subtitle: 'Перед пением — 30 сек',
      color: '#E67E22',
      href: '/warmup',
      unlocked: true,
    },
    {
      id: 'catch',
      emoji: '⭐',
      title: 'Поймай ноту',
      subtitle: 'Лови звёзды голосом',
      color: '#F39C12',
      href: '/catch-game',
      unlocked: lessonDone,
      done: profile.stickers.includes('catch-game'),
    },
    {
      id: 'vocalises',
      emoji: '🎼',
      title: 'Распевки',
      subtitle: 'Ма-мэ-ми на 3 нотах',
      color: '#5DADE2',
      href: '/vocalises',
      unlocked: true,
      done: profile.stickers.includes('vocalise-first'),
    },
    {
      id: 'tongue-twisters',
      emoji: '👅',
      title: 'Скороговорки',
      subtitle: 'Чёткие слова',
      color: '#F7B731',
      href: '/tongue-twisters',
      unlocked: true,
      done: profile.stickers.includes('articulation-3'),
    },
    {
      id: 'ear-training',
      emoji: '👂',
      title: 'Тренировка слуха',
      subtitle: 'Угадай ноту и инструмент',
      color: '#8E44AD',
      href: '/ear-training',
      unlocked: true,
      done: profile.stickers.includes('ear-10'),
    },
    {
      id: 'studio',
      emoji: '🎙',
      title: 'Студия',
      subtitle: 'Запиши с эффектами',
      color: '#1ABC9C',
      href: '/studio',
      unlocked: true,
      done: profile.stickers.includes('studio-first'),
    },
    {
      id: 'compose',
      emoji: '🎶',
      title: 'Сочини мелодию',
      subtitle: 'Спой — а я сыграю',
      color: '#9B59B6',
      href: '/compose',
      unlocked: true,
      done: profile.stickers.includes('composer-first'),
    },
    {
      id: 'patterns',
      emoji: '🌊',
      title: 'Паттерны',
      subtitle: 'Глиссандо, стаккато, легато',
      color: '#16A085',
      href: '/patterns',
      unlocked: lessonDone,
      done: profile.stickers.includes('patterns-first'),
    },
    {
      id: 'long-note',
      emoji: '🐉',
      title: 'Длинная нота',
      subtitle: profile.bestLongNoteSec > 0
        ? `Рекорд: ${profile.bestLongNoteSec.toFixed(1)}с`
        : 'Тяни ноту как можно дольше',
      color: '#27AE60',
      href: '/long-note',
      unlocked: true,
      done: profile.stickers.includes('long-5sec'),
    },
    {
      id: 'emotions',
      emoji: '🎭',
      title: 'Эмоции',
      subtitle: 'Спой по-разному: весело, грустно',
      color: '#D35400',
      href: '/emotions',
      unlocked: lessonDone,
      done: profile.stickers.includes('emotions-first'),
    },
    {
      id: 'sight-singing',
      emoji: '📜',
      title: 'Ноты на стане',
      subtitle: 'Зверюшки-ноты: До 🐱, Ре 🐶',
      color: '#7F8C8D',
      href: '/sight-singing',
      unlocked: lessonDone,
      done: profile.stickers.includes('sight-singing-first'),
    },
    {
      id: 'harmony',
      emoji: '🌈',
      title: 'Гармония',
      subtitle: 'Поём в два голоса',
      color: '#9B59B6',
      href: '/harmony',
      unlocked: lessonDone,
      done: profile.stickers.includes('harmony-first'),
    },
    {
      id: 'vibrato',
      emoji: '〰',
      title: 'Вибрато',
      subtitle: 'Для продвинутых — качай голосом',
      color: '#C0392B',
      href: '/vibrato',
      unlocked: lessonDone,
      done: profile.stickers.includes('vibrato-first'),
    },
    {
      id: 'parent-duets',
      emoji: '👨‍👧',
      title: 'Дуэт со взрослым',
      subtitle: 'Послушай и подпой',
      color: '#F39C12',
      href: '/parent-duets',
      unlocked: true,
      done: profile.stickers.includes('duet-parent'),
    },
    {
      id: 'postcards',
      emoji: '💌',
      title: 'Мои открытки',
      subtitle: 'Скачай и отправь',
      color: '#EB6BCC',
      href: '/postcards',
      unlocked: true,
      done: profile.stickers.length >= 5,
    },
    {
      id: 'collection',
      emoji: '🏆',
      title: 'Моя коллекция',
      subtitle: 'Рекорды и достижения',
      color: '#F1C40F',
      href: '/collection',
      unlocked: true,
    },
    {
      id: 'shop',
      emoji: '🛒',
      title: 'Магазин',
      subtitle: `Нотки: ${profile.coins}`,
      color: '#16A085',
      href: '/shop',
      unlocked: true,
    },
    {
      id: 'world-trip',
      emoji: '🌍',
      title: 'Путешествие',
      subtitle: `Стран: ${profile.visitedCountries.length} / 6`,
      color: '#2980B9',
      href: '/world-trip',
      unlocked: lessonDone,
      done: profile.visitedCountries.length >= 6,
    },
    {
      id: 'story',
      emoji: '📜',
      title: 'История маскота',
      subtitle:
        profile.storyProgress < 0
          ? 'Помоги маскоту вернуться домой'
          : profile.storyProgress >= 7
            ? 'Маскот дома! ✓'
            : `Глава ${profile.storyProgress + 1} / 7`,
      color: '#8E44AD',
      href: '/story',
      unlocked: true,
      done: profile.storyProgress >= 7,
    },
    {
      id: 'fairytales',
      emoji: '📖',
      title: 'Сказки',
      subtitle: `Прочитано: ${profile.tellTalesDone.length} / 3`,
      color: '#D4AC0D',
      href: '/fairytales',
      unlocked: true,
      done: profile.tellTalesDone.length >= 3,
    },
    {
      id: 'instruments',
      emoji: '🎼',
      title: 'Инструменты',
      subtitle: `Послушал: ${profile.instrumentsHeard.length} / 6`,
      color: '#6C5CE7',
      href: '/instruments',
      unlocked: true,
      done: profile.instrumentsHeard.length >= 6,
    },
    {
      id: 'nature',
      emoji: '🌿',
      title: 'Природа',
      subtitle: profile.stickers.includes('meditation-first')
        ? 'Расслабься под звуки'
        : 'Лес, море, дождь и медитация',
      color: '#27AE60',
      href: '/nature',
      unlocked: true,
      done: profile.stickers.includes('meditation-first'),
    },
    {
      id: 'genres',
      emoji: '🎭',
      title: 'Жанры',
      subtitle: `Миров открыто: ${profile.visitedGenres.length} / 4`,
      color: '#E94560',
      href: '/genres',
      unlocked: lessonDone,
      done: profile.visitedGenres.length >= 4,
    },
    {
      id: 'free-play',
      emoji: '🎶',
      title: 'Караоке',
      subtitle: 'Пой любимые песни',
      color: '#E94560',
      href: '/(tabs)/explore',
      unlocked: lessonDone,
    },
    {
      id: 'concert',
      emoji: '🎤',
      title: 'Концерт',
      subtitle: profile.concertCompletions > 0
        ? `Выступлений: ${profile.concertCompletions}`
        : 'Сцена, прожекторы, овации',
      color: '#FFEC8B',
      href: '/concert',
      unlocked: lessonDone,
      done: profile.concertCompletions > 0,
    },
    {
      id: 'duel',
      emoji: '🤝',
      title: 'С другом',
      subtitle: profile.duelGamesPlayed > 0
        ? `Раундов: ${profile.duelGamesPlayed}`
        : 'Кто дольше держит ноту?',
      color: '#3498DB',
      href: '/duel',
      unlocked: true,
      done: profile.duelGamesPlayed > 0,
    },
    {
      id: 'family',
      emoji: '👨‍👩‍👧',
      title: 'Семья',
      subtitle: profile.familyMembers.length === 0
        ? 'Добавь маму, тётю, бабушку'
        : `Родных: ${profile.familyMembers.length}`,
      color: '#FFD700',
      href: '/family',
      unlocked: true,
      done: profile.familyMembers.length > 0,
    },
    {
      id: 'video',
      emoji: '🎬',
      title: 'Видеоконцерт',
      subtitle: profile.videoRecordingsCount > 0
        ? `Видео: ${profile.videoRecordingsCount}`
        : 'Сними своё выступление',
      color: '#9B59B6',
      href: '/video',
      unlocked: lessonDone,
      done: profile.videoRecordingsCount > 0,
    },
    {
      id: 'portfolio',
      emoji: '📔',
      title: 'Портфолио',
      subtitle: 'Покажи бабушке свою страничку',
      color: '#FFD700',
      href: '/portfolio',
      unlocked: true,
      done: profile.stickers.includes('portfolio-first'),
    },
  ];

  // Светло-голубая палитра для светлой темы (нежные пастельные тона, как
  // просила пользователь). Тёмная — оставляем как раньше. Применяем только
  // на главной карте — остальные экраны пока тёмные.
  const isLight = profile.theme === 'light';
  const palette = isLight
    ? {
        bg: '#E8F1F8',
        cardBg: '#FFFFFF',
        text: '#1F2A44',
        subText: '#5A6A82',
        accent: '#3498DB',
        sectionTitle: '#1F2A44',
        sectionHint: '#5A6A82',
        islandLockedBg: '#C8D6E2',
      }
    : {
        bg: profile.quietMode ? '#0F0A1F' : '#1A1A2E',
        cardBg: '#16213E',
        text: '#FFFFFF',
        subText: '#AAAAAA',
        accent: '#FFD700',
        sectionTitle: '#FFFFFF',
        sectionHint: '#888888',
        islandLockedBg: '#3A3A55',
      };

  return (
    <ScrollView
      style={{ backgroundColor: palette.bg }}
      contentContainerStyle={[
        styles.container,
        { backgroundColor: palette.bg },
      ]}
    >
      <View style={styles.heroRow}>
        <Mascot
          isSpeaking={voice.isSpeaking}
          size={64}
          emotion={profile.quietMode ? 'sleeping' : 'idle'}
        />
        <View style={styles.heroText}>
          <Text style={[styles.greeting, { color: palette.text }]}>
            Привет, {profile.name}! 👋
          </Text>
          <Text style={[styles.greetingSub, { color: palette.subText }]}>
            {streak > 0 ? `🔥 ${streak} дн. подряд · ` : ''}
            {profile.totalStars} ⭐ · 🎵 {profile.coins}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => update({ quietMode: !profile.quietMode })}
          style={styles.logoutBtn}
          accessibilityLabel={profile.quietMode ? 'Выключить тихий режим' : 'Включить тихий режим'}
        >
          <Text style={styles.logoutBtnText}>{profile.quietMode ? '🌙' : '☀'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={openProfile} style={styles.logoutBtn} accessibilityLabel="Профиль">
          <Text style={styles.logoutBtnText}>👤</Text>
        </TouchableOpacity>
      </View>

      {(() => {
        const today = new Date().toISOString().slice(0, 10);
        const mt = profile.moodToday;
        if (!mt || mt.date !== today || mt.mood === 'normal') return null;
        if (moodBannerDismissed) return null;
        const cfg = MOOD_BANNERS[mt.mood];
        return (
          <TouchableOpacity
            style={[
              styles.seasonBanner,
              { backgroundColor: cfg.accent + '22', borderColor: cfg.accent + '88' },
            ]}
            activeOpacity={0.85}
            onPress={() => {
              setMoodBannerDismissed(true);
              router.push(cfg.href as any);
            }}
          >
            <Text style={styles.seasonEmoji}>{cfg.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[styles.seasonTitle, { color: cfg.accent }]}>{cfg.text}</Text>
              <Text style={styles.seasonHint}>{cfg.cta} →</Text>
            </View>
            <TouchableOpacity
              onPress={e => {
                e.stopPropagation?.();
                setMoodBannerDismissed(true);
              }}
              style={{ padding: 6 }}
            >
              <Text style={{ color: '#FFFFFFAA', fontSize: 16 }}>✕</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        );
      })()}

      {season && (
        <View
          style={[
            styles.seasonBanner,
            { backgroundColor: season.accentSoft, borderColor: season.accent + '88' },
          ]}
        >
          <Text style={styles.seasonEmoji}>{season.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.seasonTitle, { color: season.accent }]}>
              Сейчас: {season.name}
            </Text>
            <Text style={[styles.seasonHint, isLight && { color: '#1F2A44' }]}>
              {season.greeting}
            </Text>
            {next && (
              <Text style={[styles.seasonCountdown, isLight && { color: '#5A6A82' }]}>
                До {next.season.name}: {next.days} {pluralDays(next.days)}
              </Text>
            )}
          </View>
        </View>
      )}

      <TouchableOpacity
        style={[
          styles.questsBar,
          isLight && { backgroundColor: '#FFFFFF', borderColor: '#3498DB55' },
        ]}
        onPress={() => router.push('/quests' as any)}
        activeOpacity={0.85}
      >
        <View style={styles.questsBarLeft}>
          <Text style={[styles.questsBarTitle, isLight && { color: '#1F2A44' }]}>
            Сегодняшние квесты
          </Text>
          <Text style={[styles.questsBarSub, isLight && { color: '#5A6A82' }]}>
            {dailyQuests.doneCount} / {dailyQuests.totalCount}
            {dailyQuests.allDone ? ' · +нотки получены!' : ''}
          </Text>
        </View>
        <View style={styles.questsBarDots}>
          {dailyQuests.quests.map(q => (
            <View
              key={q.id}
              style={[styles.questBarDot, q.done && styles.questBarDotDone]}
            >
              <Text style={styles.questBarDotEmoji}>{q.done ? '✓' : q.emoji}</Text>
            </View>
          ))}
        </View>
      </TouchableOpacity>

      <Modal
        visible={!!reminder}
        transparent
        animationType="fade"
        onRequestClose={() => {
          voice.stop();
          dismissReminder();
        }}
      >
        <View style={modalStyles.backdrop}>
          <View style={[modalStyles.card, { borderColor: '#FFD70077' }]}>
            <Mascot size={84} emotion="happy" />
            <Text style={modalStyles.reminderTitle}>
              {reminder?.daysSinceLast && reminder.daysSinceLast > 7 ? '🌙' : '👋'}{' '}
              {reminder?.daysSinceLast} дн. назад
            </Text>
            <Text style={modalStyles.reminderMessage}>{reminder?.message}</Text>
            <TouchableOpacity
              style={modalStyles.reminderPrimaryBtn}
              onPress={() => {
                voice.stop();
                dismissReminder();
              }}
            >
              <Text style={modalStyles.reminderPrimaryBtnText}>{reminder?.cta ?? 'Поехали!'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={modalStyles.reminderSecondaryBtn}
              onPress={() => {
                voice.stop();
                dismissReminder();
              }}
            >
              <Text style={modalStyles.reminderSecondaryText}>Позже</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={profileOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileOpen(false)}
      >
        <TouchableOpacity
          style={modalStyles.backdrop}
          activeOpacity={1}
          onPress={() => {
            voice.stop();
            setProfileOpen(false);
          }}
        >
          <View style={modalStyles.card} onStartShouldSetResponder={() => true}>
            <Mascot size={84} emotion="happy" />
            <Text style={modalStyles.name}>{profile.name}</Text>
            <Text style={modalStyles.sub}>Друг: {getMascot(profile.mascotType).name}</Text>

            <View style={modalStyles.statsRow}>
              <View style={modalStyles.statCell}>
                <Text style={modalStyles.statValue}>{profile.totalStars}</Text>
                <Text style={modalStyles.statLabel}>⭐ звёзд</Text>
              </View>
              <View style={modalStyles.statCell}>
                <Text style={modalStyles.statValue}>{streak}</Text>
                <Text style={modalStyles.statLabel}>🔥 дней</Text>
              </View>
              <View style={modalStyles.statCell}>
                <Text style={modalStyles.statValue}>{profile.level}</Text>
                <Text style={modalStyles.statLabel}>🎵 уровень</Text>
              </View>
            </View>

            <TouchableOpacity
              style={modalStyles.closeBtn}
              onPress={() => {
                voice.stop();
                setProfileOpen(false);
              }}
            >
              <Text style={modalStyles.closeBtnText}>Закрыть</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={modalStyles.mascotBtn}
              onPress={() => {
                voice.stop();
                setProfileOpen(false);
                // onboard-mascot сам вернёт на карту, если profile.onboarded=true.
                router.push('/onboard-mascot' as any);
              }}
            >
              <Text style={modalStyles.mascotBtnText}>🦊 Поменять маскота</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={modalStyles.themeBtn}
              onPress={() =>
                update({ theme: profile.theme === 'light' ? 'dark' : 'light' })
              }
            >
              <Text style={modalStyles.themeBtnText}>
                {profile.theme === 'light'
                  ? '🌙 Тёмная тема'
                  : '☁ Светлая тема (голубая)'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={modalStyles.voiceBtn}
              onPress={() => update({ voiceEnabled: !profile.voiceEnabled })}
            >
              <Text style={modalStyles.voiceBtnText}>
                {profile.voiceEnabled ? '🔔 Голос маскота: ВКЛ' : '🔕 Голос маскота: ВЫКЛ'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={modalStyles.logoutBtn}
              onPress={() => {
                const ok =
                  typeof window === 'undefined'
                    ? true
                    : window.confirm?.('Сменить пользователя? Войди обратно, чтобы вернуть прогресс.');
                if (!ok) return;
                setProfileOpen(false);
                handleLogout();
              }}
            >
              <Text style={modalStyles.logoutBtnText}>Сменить пользователя</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Text style={[styles.sectionTitle, { color: palette.sectionTitle }]}>
        Карта приключений
      </Text>
      <Text style={[styles.sectionHint, { color: palette.sectionHint }]}>
        Нажми на остров, чтобы начать
      </Text>

      <View style={styles.path}>
        {islands.map((island, i) => (
          // Раньше был зигзаг по 1 острову в ряд — растягивал карту так,
          // что приходилось много прокручивать. Теперь компактная сетка 3×N
          // через flex-wrap: расстояния между островами одинаковые, прокрутка
          // в 3 раза короче.
          <View key={island.id} style={styles.islandSlot}>
            <IslandCard island={island} index={i} titleColor={palette.text} />
          </View>
        ))}
      </View>

      <StickerStrip profile={profile} />

      <Modal
        visible={quietPromptOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQuietPromptOpen(false)}
      >
        <View style={modalStyles.backdrop}>
          <View style={[modalStyles.card, { borderColor: '#9B59B677' }]}>
            <Mascot size={84} emotion="sleeping" />
            <Text style={[secretStyles.name, { marginTop: 8 }]}>🌙 Уже вечер</Text>
            <Text style={[modalStyles.reminderMessage, { marginTop: 6 }]}>
              Может, перейдём в тихий режим? Маскот будет говорить тише.
            </Text>
            <TouchableOpacity
              style={[modalStyles.reminderPrimaryBtn, { backgroundColor: '#9B59B6' }]}
              onPress={() => {
                update({ quietMode: true });
                setQuietPromptOpen(false);
              }}
            >
              <Text style={modalStyles.reminderPrimaryBtnText}>Давай 🌙</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={modalStyles.reminderSecondaryBtn}
              onPress={() => setQuietPromptOpen(false)}
            >
              <Text style={modalStyles.reminderSecondaryText}>Ещё не сейчас</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!secretInfo}
        transparent
        animationType="fade"
        onRequestClose={secrets.dismiss}
      >
        <View style={modalStyles.backdrop}>
          <View style={[modalStyles.card, { borderColor: '#FFD70077' }]}>
            <Mascot size={84} emotion="cheering" />
            <Text style={secretStyles.title}>🎉 Секрет открыт!</Text>
            <Text style={secretStyles.bigEmoji}>{secretInfo?.emoji}</Text>
            <Text style={secretStyles.name}>{secretInfo?.name}</Text>
            <Text style={secretStyles.reward}>
              +{secretInfo?.reward} 🎵 в магазин
            </Text>
            <TouchableOpacity
              style={modalStyles.reminderPrimaryBtn}
              onPress={() => {
                voice.stop();
                secrets.dismiss();
              }}
            >
              <Text style={modalStyles.reminderPrimaryBtnText}>Класс!</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const secretStyles = StyleSheet.create({
  title: { color: '#FFD700', fontSize: 16, fontWeight: '800', marginTop: 6 },
  bigEmoji: { fontSize: 56, marginTop: 4 },
  name: { color: '#FFF', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  reward: { color: '#2ECC71', fontSize: 14, fontWeight: '700', marginTop: 4 },
});

function IslandCard({ island, index, titleColor }: { island: Island; index: number; titleColor: string }) {
  const wobble = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!island.unlocked) return;
    Animated.loop(
      Animated.sequence([
        Animated.timing(wobble, {
          toValue: 1,
          duration: 1800 + index * 200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(wobble, {
          toValue: 0,
          duration: 1800 + index * 200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [island.unlocked]);

  const translateY = wobble.interpolate({ inputRange: [0, 1], outputRange: [0, -4] });
  const baseColor = island.unlocked ? island.color : '#3A3A55';

  return (
    <Animated.View style={{ transform: [{ translateY }], alignItems: 'center' }}>
      <TouchableOpacity
        disabled={!island.unlocked}
        onPress={() => router.push(island.href as any)}
        activeOpacity={0.85}
        style={styles.islandTouch}
      >
        <View style={[styles.islandShadow, { backgroundColor: baseColor + '55' }]} />
        <View
          style={[
            styles.islandTop,
            {
              backgroundColor: baseColor,
              borderColor: baseColor,
              opacity: island.unlocked ? 1 : 0.55,
            },
          ]}
        >
          <Text style={styles.islandEmoji}>
            {island.unlocked ? island.emoji : '🔒'}
          </Text>
          {island.done && (
            <View style={[styles.doneCheck, { backgroundColor: '#2ECC71' }]}>
              <Text style={styles.doneCheckText}>✓</Text>
            </View>
          )}
          {island.badge && island.unlocked && !island.done && (
            <View style={styles.islandBadge}>
              <Text style={styles.islandBadgeText}>{island.badge}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
      <Text
        style={[
          styles.islandTitle,
          { color: titleColor },
          !island.unlocked && { opacity: 0.45 },
        ]}
      >
        {island.title}
      </Text>
      <Text style={styles.islandSub} numberOfLines={1}>
        {island.unlocked ? island.subtitle : 'Открой через урок'}
      </Text>
    </Animated.View>
  );
}

function StickerStrip({ profile }: { profile: ReturnType<typeof useUserProfile>['profile'] }) {
  const earned = STICKERS.filter(s => profile.stickers.includes(s.id));
  const next = STICKERS.find(s => !profile.stickers.includes(s.id));
  return (
    <View style={styles.stickerStrip}>
      <Text style={styles.sectionTitle}>
        Стикеры — {earned.length} / {STICKERS.length}
      </Text>
      <View style={styles.stickerRow}>
        {earned.slice(-6).map(s => (
          <Text key={s.id} style={styles.stickerEmoji}>{s.emoji}</Text>
        ))}
        {next && (
          <View style={styles.nextSticker}>
            <Text style={[styles.stickerEmoji, { opacity: 0.3 }]}>{next.emoji}</Text>
            <Text style={styles.nextStickerLabel}>{next.name}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#1A1A2E',
    padding: 20,
    paddingTop: 56,
    paddingBottom: 40,
    gap: 14,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  heroText: { flex: 1 },
  greeting: { color: '#FFF', fontSize: 20, fontWeight: '800' },
  greetingSub: { color: '#FFD700', fontSize: 14, marginTop: 2, fontWeight: '600' },
  logoutBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0F1A2E',
    borderWidth: 1,
    borderColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutBtnText: { fontSize: 18 },
  seasonBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
  },
  seasonEmoji: { fontSize: 32 },
  seasonTitle: { fontSize: 14, fontWeight: '800', letterSpacing: 0.3 },
  seasonHint: { color: '#FFF', fontSize: 12, marginTop: 2, fontWeight: '600' },
  seasonCountdown: { color: '#AAA', fontSize: 10, marginTop: 4, fontStyle: 'italic' },
  questsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FFD70044',
  },
  questsBarLeft: { flex: 1 },
  questsBarTitle: { color: '#FFD700', fontSize: 13, fontWeight: '800' },
  questsBarSub: { color: '#FFF', fontSize: 12, marginTop: 2 },
  questsBarDots: { flexDirection: 'row', gap: 6 },
  questBarDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F1A2E',
    borderWidth: 2,
    borderColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  questBarDotDone: {
    backgroundColor: '#1F3A2A',
    borderColor: '#2ECC71',
  },
  questBarDotEmoji: { fontSize: 16 },
  sectionTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 8,
  },
  sectionHint: {
    color: '#888',
    fontSize: 13,
    marginTop: -8,
  },
  path: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginTop: 10,
    paddingHorizontal: 4,
  },
  islandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  islandSlot: {
    // 4 острова в ряд — самая плотная сетка, что хорошо помещается на
    // мобильных экранах. Без подзаголовка, только эмодзи + короткое имя.
    width: '24%',
    alignItems: 'center',
  },
  islandTouch: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  islandShadow: {
    position: 'absolute',
    bottom: 3,
    width: 60,
    height: 12,
    borderRadius: 30,
    opacity: 0.6,
  },
  islandTop: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopLeftRadius: 50,
    borderTopRightRadius: 50,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    borderWidth: 3,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  islandEmoji: {
    fontSize: 24,
  },
  doneCheck: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#1A1A2E',
  },
  doneCheckText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  islandTitle: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
    textAlign: 'center',
    paddingHorizontal: 2,
  },
  // Подзаголовок не показываем в плотной сетке — берёт слишком много места.
  // Если потребуется детализация, лучше открывать карточку острова.
  islandSub: {
    display: 'none',
  },
  islandBadge: {
    position: 'absolute',
    top: -4,
    left: -4,
    backgroundColor: '#FFD700',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1A1A2E',
  },
  islandBadgeText: {
    color: '#1A1A2E',
    fontSize: 8,
    fontWeight: '800',
  },
  stickerStrip: {
    marginTop: 14,
    gap: 8,
  },
  stickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  stickerEmoji: { fontSize: 28 },
  nextSticker: {
    marginLeft: 'auto',
    alignItems: 'center',
  },
  nextStickerLabel: { color: '#666', fontSize: 9, marginTop: -2 },
});

const modalStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000A',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#16213E',
    borderRadius: 22,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  name: {
    color: '#FFD700',
    fontSize: 26,
    fontWeight: '800',
    marginTop: 6,
  },
  sub: {
    color: '#AAA',
    fontSize: 13,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    marginBottom: 6,
  },
  statCell: {
    backgroundColor: '#0F1A2E',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    minWidth: 78,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  statValue: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  statLabel: { color: '#888', fontSize: 11, marginTop: 2 },
  closeBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingHorizontal: 32,
    paddingVertical: 12,
    marginTop: 10,
  },
  closeBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  mascotBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FFD70066',
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  mascotBtnText: { color: '#FFD700', fontSize: 14, fontWeight: '700' },
  themeBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#85C1E966',
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  themeBtnText: { color: '#85C1E9', fontSize: 14, fontWeight: '700' },
  voiceBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2ECC7166',
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  voiceBtnText: { color: '#2ECC71', fontSize: 14, fontWeight: '700' },
  logoutBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 4,
  },
  logoutBtnText: { color: '#888', fontSize: 13, fontWeight: '600' },
  reminderTitle: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 6,
    letterSpacing: 0.3,
  },
  reminderMessage: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 4,
    marginBottom: 8,
  },
  reminderPrimaryBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingHorizontal: 32,
    paddingVertical: 12,
    marginTop: 6,
  },
  reminderPrimaryBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  reminderSecondaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 2,
  },
  reminderSecondaryText: { color: '#888', fontSize: 13, fontWeight: '600' },
});
