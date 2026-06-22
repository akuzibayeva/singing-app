import { useEffect, useMemo, useRef } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { STORY_CHAPTERS, isStoryComplete } from '@/constants/storyChapters';

// Фаза 9.1 README — сюжетный режим. Линейная история через 7 «островов».
// Каждый остров отсылает к существующему экрану — никакого дублирования.
// При возврате на /story экран сам подмотает прогресс, если предикат главы
// стал true пока ребёнок выполнял задание.

export default function StoryScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const greetedRef = useRef(false);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  // При первом заходе ставим storyProgress=0, если ещё -1.
  useEffect(() => {
    if (profile.storyProgress === -1) {
      update({ storyProgress: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Подмотка прогресса: если предикат текущей главы стал true — двигаемся
  // дальше и показываем outro.
  useEffect(() => {
    const idx = Math.max(0, profile.storyProgress);
    if (idx >= STORY_CHAPTERS.length) return;
    const ch = STORY_CHAPTERS[idx];
    if (!ch.isDone(profile)) return;
    const newProgress = idx + 1;
    const newStickers: string[] = [];
    if (newProgress >= STORY_CHAPTERS.length && !profile.stickers.includes('story-complete')) {
      newStickers.push('story-complete');
    }
    update({
      storyProgress: newProgress,
      stickers: newStickers.length
        ? [...new Set([...profile.stickers, ...newStickers])]
        : profile.stickers,
      coins: profile.coins + 5,
    });
    // Без setTimeout — iPhone Safari теряет user-gesture при задержке.
    voice.speak(ch.outro, { rate: 0.95, pitch: 1.2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    profile.stickers.length,
    profile.lessonsCompleted.length,
    profile.bestLongNoteSec,
  ]);

  const complete = isStoryComplete(profile);
  const idx = Math.min(STORY_CHAPTERS.length - 1, Math.max(0, profile.storyProgress));
  const chapter = STORY_CHAPTERS[idx];

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () => {
        if (complete) {
          voice.speak('Ты прошёл всё путешествие. Спасибо!', { rate: 0.95, pitch: 1.2 });
        } else {
          voice.speak(chapter.intro, { rate: 0.95 });
        }
      },
      500,
    );
    return () => clearTimeout(t);
  }, [voice, complete, chapter.intro]);

  const progressPct = useMemo(
    () => Math.round((Math.max(0, profile.storyProgress) / STORY_CHAPTERS.length) * 100),
    [profile.storyProgress],
  );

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
        <Text style={styles.headerTitle}>История маскота</Text>
        <View style={styles.progressPill}>
          <Text style={styles.progressText}>
            {Math.max(0, profile.storyProgress)} / {STORY_CHAPTERS.length}
          </Text>
        </View>
      </View>

      <View style={styles.progressBarOuter}>
        <View style={[styles.progressBarInner, { width: `${progressPct}%` as any }]} />
      </View>

      <View style={styles.chaptersPath}>
        {STORY_CHAPTERS.map((c, i) => {
          const done = profile.storyProgress > i;
          const current = profile.storyProgress === i;
          return (
            <View key={c.id} style={styles.pathRow}>
              <View
                style={[
                  styles.pathDot,
                  done && styles.pathDotDone,
                  current && styles.pathDotCurrent,
                ]}
              >
                <Text style={styles.pathDotEmoji}>
                  {done ? '✓' : current ? c.emoji : '🔒'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.pathTitle, !done && !current && { color: '#666' }]}>
                  {c.title}
                </Text>
                <Text style={styles.pathNpc}>
                  {c.npc.emoji} {c.npc.name}
                </Text>
              </View>
              {i < STORY_CHAPTERS.length - 1 && (
                <View
                  style={[styles.pathLine, done && { backgroundColor: '#2ECC71' }]}
                />
              )}
            </View>
          );
        })}
      </View>

      {!complete && (
        <View style={styles.currentCard}>
          <View style={styles.npcRow}>
            <Text style={styles.npcEmoji}>{chapter.npc.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.npcName}>{chapter.npc.name}</Text>
              <Text style={styles.npcSub}>встречает тебя на «{chapter.title}»</Text>
            </View>
          </View>
          <Mascot size={64} emotion="happy" />
          <Text style={styles.chapterIntro}>{chapter.intro}</Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => {
              voice.stop();
              router.push(chapter.href as any);
            }}
          >
            <Text style={styles.primaryBtnText}>{chapter.hrefLabel}</Text>
          </TouchableOpacity>
        </View>
      )}

      {complete && (
        <View style={[styles.currentCard, styles.completeCard]}>
          <Mascot size={120} emotion="cheering" />
          <Text style={styles.completeTitle}>🏠 Маскот дома!</Text>
          <Text style={styles.completeSub}>
            Ты прошёл все 7 островов. Открыт свободный режим.
          </Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => router.replace('/(tabs)' as any)}
          >
            <Text style={styles.primaryBtnText}>🏠 На главную</Text>
          </TouchableOpacity>
        </View>
      )}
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
  progressPill: {
    backgroundColor: '#3A2F0A',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#FFD70066',
  },
  progressText: { color: '#FFD700', fontSize: 14, fontWeight: '800' },
  progressBarOuter: {
    width: '100%',
    height: 10,
    borderRadius: 5,
    backgroundColor: '#16213E',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  progressBarInner: {
    height: '100%',
    backgroundColor: '#FFD700',
    minWidth: 4,
  },
  chaptersPath: {
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 6,
  },
  pathRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  pathDot: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0F1A2E',
    borderWidth: 2,
    borderColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pathDotDone: { backgroundColor: '#1F3A2A', borderColor: '#2ECC71' },
  pathDotCurrent: { backgroundColor: '#3A2F0A', borderColor: '#FFD700' },
  pathDotEmoji: { fontSize: 20 },
  pathTitle: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  pathNpc: { color: '#888', fontSize: 11, marginTop: 1 },
  pathLine: {
    position: 'absolute',
    left: 21,
    top: 48,
    width: 2,
    height: 16,
    backgroundColor: '#2A2A4A',
  },
  currentCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 16,
    alignItems: 'center',
    gap: 10,
    borderWidth: 2,
    borderColor: '#FFD70066',
  },
  completeCard: { borderColor: '#2ECC71' },
  npcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    backgroundColor: '#0F1A2E',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  npcEmoji: { fontSize: 36 },
  npcName: { color: '#FFD700', fontSize: 14, fontWeight: '800' },
  npcSub: { color: '#AAA', fontSize: 11, marginTop: 1 },
  chapterIntro: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  primaryBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingHorizontal: 24,
    paddingVertical: 14,
    minWidth: 180,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  completeTitle: { color: '#2ECC71', fontSize: 24, fontWeight: '800' },
  completeSub: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
});
