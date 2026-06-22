import { useEffect, useMemo, useRef } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useStreak } from '@/hooks/useStreak';
import { useUserProfile } from '@/hooks/useUserProfile';
import { STICKERS } from '@/constants/stickers';
import { SECRETS } from '@/constants/secrets';
import { computePersonalBests, midiName } from '@/utils/personalBests';

// Фаза 5.4 + 5.6 README — «Моя коллекция». Сетка карточек с личными рекордами
// (длинная нота, самые попадающие ноты, диапазон, точность, стикеры).
// Карточки, для которых ещё нет данных, рисуются с замком/вопросом.

interface CardData {
  id: string;
  emoji: string;
  title: string;
  value: string;
  hint: string;
  unlocked: boolean;
  color: string;
}

export default function CollectionScreen() {
  const { profile } = useUserProfile();
  const { streak } = useStreak();
  const voice = useMascotVoice();
  const greetedRef = useRef(false);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () => voice.speak('Это твои рекорды и достижения. Здорово!', { rate: 0.95 }),
      500,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bests = useMemo(() => computePersonalBests(profile), [profile]);

  const cards: CardData[] = [
    {
      id: 'long-note',
      emoji: '🐉',
      title: 'Самая длинная нота',
      value: bests.longestNoteSec > 0 ? `${bests.longestNoteSec.toFixed(1)} с` : '—',
      hint: bests.longestNoteSec > 0
        ? 'Дыхание дракона'
        : 'Пройди «Длинная нота», чтобы открыть',
      unlocked: bests.longestNoteSec > 0,
      color: '#27AE60',
    },
    {
      id: 'highest',
      emoji: '🚀',
      title: 'Покоритель высот',
      value: bests.highestHitMidi !== null ? midiName(bests.highestHitMidi) : '—',
      hint: bests.highestHitMidi !== null
        ? 'Самая высокая нота, в которую попадал(а)'
        : 'Поиграй в уроки или «Поймай ноту»',
      unlocked: bests.highestHitMidi !== null,
      color: '#E67E22',
    },
    {
      id: 'lowest',
      emoji: '🐳',
      title: 'Глубокий бас',
      value: bests.lowestHitMidi !== null ? midiName(bests.lowestHitMidi) : '—',
      hint: bests.lowestHitMidi !== null
        ? 'Самая низкая попаданная нота'
        : 'Открой, попадая в низкие ноты',
      unlocked: bests.lowestHitMidi !== null,
      color: '#3498DB',
    },
    {
      id: 'accuracy',
      emoji: '🎯',
      title: 'Точность',
      value: bests.totalNotesAttempted > 0 ? `${bests.accuracyPct}%` : '—',
      hint: `Из ${bests.totalNotesAttempted} попыток`,
      unlocked: bests.totalNotesAttempted > 0,
      color: '#2ECC71',
    },
    {
      id: 'streak',
      emoji: '🔥',
      title: 'Серия',
      value: streak > 0 ? `${streak} дн.` : '—',
      hint: streak > 0 ? 'Дней подряд' : 'Заходи каждый день',
      unlocked: streak > 0,
      color: '#FF6B3D',
    },
    {
      id: 'stars',
      emoji: '⭐',
      title: 'Звёзды',
      value: profile.totalStars > 0 ? String(profile.totalStars) : '—',
      hint: 'Заработано за всё время',
      unlocked: profile.totalStars > 0,
      color: '#FFD700',
    },
    {
      id: 'lessons',
      emoji: '📚',
      title: 'Уроки',
      value: bests.lessonsDone > 0 ? String(bests.lessonsDone) : '—',
      hint: 'Пройдено уроков',
      unlocked: bests.lessonsDone > 0,
      color: '#9B59B6',
    },
    {
      id: 'stickers',
      emoji: '🏅',
      title: 'Стикеры',
      value: `${bests.stickersEarned} / ${STICKERS.length}`,
      hint: 'Собрано из всех',
      unlocked: bests.stickersEarned > 0,
      color: '#F39C12',
    },
  ];

  const earnedStickers = STICKERS.filter(s => profile.stickers.includes(s.id));
  const lockedStickers = STICKERS.filter(s => !profile.stickers.includes(s.id));

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            voice.stop();
            router.back();
          }}
          style={styles.backBtn}
        >
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Моя коллекция</Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.mascotRow}>
        <Mascot isSpeaking={voice.isSpeaking} emotion="cheering" size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>Личные рекорды</Text>
          <Text style={styles.heroSub}>Только твои достижения — не сравниваем с другими</Text>
        </View>
      </View>

      <View style={styles.grid}>
        {cards.map(c => (
          <View
            key={c.id}
            style={[
              styles.card,
              { borderColor: c.unlocked ? c.color + '88' : '#2A2A4A' },
            ]}
          >
            <Text style={[styles.cardEmoji, !c.unlocked && styles.locked]}>
              {c.unlocked ? c.emoji : '🔒'}
            </Text>
            <Text style={[styles.cardValue, { color: c.unlocked ? c.color : '#666' }]}>
              {c.value}
            </Text>
            <Text style={styles.cardTitle}>{c.title}</Text>
            <Text style={styles.cardHint} numberOfLines={2}>
              {c.hint}
            </Text>
          </View>
        ))}
      </View>

      {bests.topNotes.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Любимые ноты</Text>
          <Text style={styles.sectionHint}>Те, в которые попадаешь точнее всего</Text>
          {bests.topNotes.map(n => (
            <View key={n.midi} style={styles.noteRow}>
              <Text style={styles.noteLabel}>{midiName(n.midi)}</Text>
              <View style={styles.noteBarOuter}>
                <View
                  style={[
                    styles.noteBarInner,
                    {
                      width: `${Math.round(n.rate * 100)}%` as any,
                      backgroundColor:
                        n.rate > 0.7 ? '#2ECC71' : n.rate > 0.4 ? '#F39C12' : '#E74C3C',
                    },
                  ]}
                />
              </View>
              <Text style={styles.noteRate}>{Math.round(n.rate * 100)}%</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          Секреты — {profile.secretsUnlocked.length} / {SECRETS.length}
        </Text>
        <Text style={styles.sectionHint}>
          Открываются за необычные действия — пробуй разное!
        </Text>
        <View style={styles.stickerWrap}>
          {SECRETS.map(s => {
            const opened = profile.secretsUnlocked.includes(s.id);
            return (
              <View
                key={s.id}
                style={[
                  styles.secretCard,
                  opened && styles.secretCardOpened,
                ]}
              >
                <Text style={[styles.secretEmoji, !opened && styles.locked]}>
                  {opened ? s.emoji : '🔒'}
                </Text>
                <Text
                  style={[styles.secretName, !opened && { color: '#888' }]}
                  numberOfLines={2}
                >
                  {opened ? s.name : s.hint}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          Стикеры — {earnedStickers.length} / {STICKERS.length}
        </Text>
        {earnedStickers.length > 0 && (
          <View style={styles.stickerWrap}>
            {earnedStickers.map(s => (
              <View key={s.id} style={[styles.stickerCard, styles.stickerCardEarned]}>
                <Text style={styles.stickerEmoji}>{s.emoji}</Text>
                <Text style={styles.stickerName} numberOfLines={1}>
                  {s.name}
                </Text>
              </View>
            ))}
          </View>
        )}
        {lockedStickers.length > 0 && (
          <>
            <Text style={[styles.sectionHint, { marginTop: 6 }]}>
              Ещё нужно открыть:
            </Text>
            <View style={styles.stickerWrap}>
              {lockedStickers.map(s => (
                <View key={s.id} style={styles.stickerCard}>
                  <Text style={[styles.stickerEmoji, styles.locked]}>{s.emoji}</Text>
                  <Text style={[styles.stickerName, { color: '#666' }]} numberOfLines={1}>
                    ?
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}
      </View>
    </ScrollView>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backBtn: { padding: 8, width: 40 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: {
    flex: 1, color: '#FFF', fontSize: 18, fontWeight: '700', textAlign: 'center',
  },
  mascotRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#16213E', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#2A2A4A',
  },
  heroTitle: { color: '#FFD700', fontSize: 18, fontWeight: '800' },
  heroSub: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 2 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 4,
    minHeight: 132,
  },
  cardEmoji: { fontSize: 30 },
  cardValue: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: -2,
  },
  cardTitle: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  cardHint: {
    color: '#888',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 2,
  },
  locked: { opacity: 0.3 },
  section: {
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 6,
  },
  sectionTitle: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  sectionHint: { color: '#888', fontSize: 12 },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  noteLabel: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
    width: 56,
  },
  noteBarOuter: {
    flex: 1,
    height: 8,
    backgroundColor: '#0F1A2E',
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  noteBarInner: { height: '100%', borderRadius: 4 },
  noteRate: {
    color: '#AAA',
    fontSize: 11,
    width: 36,
    textAlign: 'right',
  },
  stickerWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  stickerCard: {
    width: 70,
    alignItems: 'center',
    padding: 6,
    backgroundColor: '#0F1A2E',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 2,
  },
  stickerCardEarned: {
    borderColor: '#FFD70066',
    backgroundColor: '#3A2F0A',
  },
  stickerEmoji: { fontSize: 26 },
  stickerName: {
    color: '#FFD700',
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  secretCard: {
    width: 100,
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#0F1A2E',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 4,
    minHeight: 80,
  },
  secretCardOpened: {
    borderColor: '#9B59B6',
    backgroundColor: '#2A1F3A',
  },
  secretEmoji: { fontSize: 28 },
  secretName: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
});
