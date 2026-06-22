import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useDailyQuests } from '@/hooks/useDailyQuests';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { ALL_DONE_BONUS } from '@/constants/quests';

// Фаза 5.2 README — экран ежедневных квестов. 3 квеста на день, прогресс
// автоматически детектится по profile (через useDailyQuests). Награда —
// «нотки» для магазина.

export default function QuestsScreen() {
  const { profile } = useUserProfile();
  const voice = useMascotVoice();
  const { quests, doneCount, totalCount, allDone } = useDailyQuests();
  const greetedRef = useRef(false);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(() => {
      const phrase = allDone
        ? 'Все три квеста на сегодня! Получи нотки в магазине!'
        : 'Вот твои три задания на сегодня. Выбери любое!';
      voice.speak(phrase, { rate: 0.95 });
    }, 500);
    return () => clearTimeout(t);
  }, [voice, allDone]);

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
        <Text style={styles.headerTitle}>Сегодняшние квесты</Text>
        <View style={styles.coinPill}>
          <Text style={styles.coinText}>🎵 {profile.coins}</Text>
        </View>
      </View>

      <View style={styles.mascotRow}>
        <Mascot
          isSpeaking={voice.isSpeaking}
          emotion={allDone ? 'cheering' : 'happy'}
          size={64}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>
            {doneCount} / {totalCount} ✓
          </Text>
          <Text style={styles.heroSub}>
            {allDone
              ? 'Все три выполнены! +' + ALL_DONE_BONUS + ' нот бонус'
              : 'Выполни задания и получи нотки'}
          </Text>
        </View>
      </View>

      <View style={styles.questsList}>
        {quests.map(q => (
          <TouchableOpacity
            key={q.id}
            style={[styles.questCard, q.done && styles.questCardDone]}
            onPress={() => {
              voice.stop();
              router.push(q.href as any);
            }}
          >
            <View
              style={[
                styles.questEmojiBox,
                q.done && { backgroundColor: '#2ECC7133', borderColor: '#2ECC71' },
              ]}
            >
              <Text style={styles.questEmoji}>{q.done ? '✓' : q.emoji}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.questTitle}>{q.title}</Text>
              <Text style={styles.questHint}>{q.hint}</Text>
            </View>
            <View style={styles.questReward}>
              <Text style={styles.questRewardValue}>+{q.reward}</Text>
              <Text style={styles.questRewardLabel}>🎵</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={styles.shopLink}
        onPress={() => router.push('/shop' as any)}
      >
        <Text style={styles.shopLinkEmoji}>🛒</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.shopLinkTitle}>Магазин маскота</Text>
          <Text style={styles.shopLinkHint}>Потрать нотки на наряды</Text>
        </View>
        <Text style={styles.shopLinkChevron}>›</Text>
      </TouchableOpacity>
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
  coinPill: {
    backgroundColor: '#3A2F0A',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#FFD70066',
  },
  coinText: { color: '#FFD700', fontSize: 14, fontWeight: '800' },
  mascotRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#16213E', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: '#2A2A4A',
  },
  heroTitle: { color: '#FFD700', fontSize: 22, fontWeight: '800' },
  heroSub: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 2 },
  questsList: { gap: 10 },
  questCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#2A2A4A',
  },
  questCardDone: {
    backgroundColor: '#1F3A2A',
    borderColor: '#2ECC71',
  },
  questEmojiBox: {
    width: 54, height: 54, borderRadius: 14,
    backgroundColor: '#0F1A2E',
    borderWidth: 1, borderColor: '#2A2A4A',
    alignItems: 'center', justifyContent: 'center',
  },
  questEmoji: { fontSize: 26 },
  questTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  questHint: { color: '#AAA', fontSize: 12, marginTop: 2 },
  questReward: {
    alignItems: 'center',
    backgroundColor: '#0F1A2E',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FFD70044',
  },
  questRewardValue: { color: '#FFD700', fontSize: 14, fontWeight: '800' },
  questRewardLabel: { fontSize: 12 },
  shopLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    marginTop: 4,
  },
  shopLinkEmoji: { fontSize: 28 },
  shopLinkTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  shopLinkHint: { color: '#888', fontSize: 12, marginTop: 2 },
  shopLinkChevron: { color: '#666', fontSize: 24 },
});
