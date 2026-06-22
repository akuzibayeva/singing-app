import { useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { Mascot } from '@/components/Mascot';
import {
  POSTCARDS,
  generatePostcardDataUrl,
  downloadPostcard,
  type PostcardDef,
} from '@/utils/postcards';

export default function PostcardsScreen() {
  const { profile } = useUserProfile();
  const voice = useMascotVoice();
  const greetedRef = useRef(false);

  const earned = useMemo(
    () => POSTCARDS.filter(p => profile.stickers.includes(p.stickerId)),
    [profile.stickers],
  );
  const locked = useMemo(
    () => POSTCARDS.filter(p => !profile.stickers.includes(p.stickerId)),
    [profile.stickers],
  );

  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(() => {
      if (earned.length === 0) {
        voice.speak(
          'Это твои открытки. Когда ты будешь получать стикеры в играх — здесь появятся открытки!',
          { rate: 0.95 },
        );
      } else {
        voice.speak(
          `У тебя ${earned.length} открыт${earned.length === 1 ? 'ка' : earned.length < 5 ? 'ки' : 'ок'}! Скачай и отправь близким.`,
          { rate: 0.95 },
        );
      }
    }, 400);
    return () => {
      clearTimeout(t);
      voice.stop();
    };
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Открытки</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.hero}>
        <Mascot isSpeaking={voice.isSpeaking} size={64} emotion="happy" />
        <Text style={styles.heroText}>
          За каждое достижение — своя открытка. Скачивай и отправляй маме, тёте, бабушке!
        </Text>
      </View>

      {earned.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyEmoji}>📭</Text>
          <Text style={styles.emptyTitle}>Открыток пока нет</Text>
          <Text style={styles.emptyHint}>
            Играй в игры и получай стикеры — за каждый появится красивая открытка.
          </Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => router.push('/(tabs)' as any)}
          >
            <Text style={styles.primaryBtnText}>На карту 🗺</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🌟 У тебя — {earned.length}</Text>
          {earned.map(p => (
            <PostcardCard key={p.stickerId} def={p} name={profile.name} earned />
          ))}
        </View>
      )}

      {locked.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🔒 Открой ещё {locked.length}</Text>
          {locked.map(p => (
            <PostcardCard key={p.stickerId} def={p} name={profile.name} earned={false} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function PostcardCard({
  def,
  name,
  earned,
}: {
  def: PostcardDef;
  name: string;
  earned: boolean;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!earned) return;
    // Генерация ~10мс — делаем в next tick, чтобы не блокировать первый paint.
    const t = setTimeout(() => {
      const url = generatePostcardDataUrl(def, name || 'Друг');
      setDataUrl(url);
    }, 0);
    return () => clearTimeout(t);
  }, [def, name, earned]);

  if (!earned) {
    return (
      <View style={styles.lockedCard}>
        <View
          style={[styles.lockedThumb, { backgroundColor: def.gradient[0] + '55' }]}
        >
          <Text style={styles.lockedThumbEmoji}>🔒</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.lockedTitle}>{def.title}</Text>
          <Text style={styles.lockedSubtitle}>{def.subtitle}</Text>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.card,
        { borderColor: def.gradient[1] + '88', backgroundColor: def.gradient[0] + '22' },
      ]}
    >
      {dataUrl ? (
        <Image source={{ uri: dataUrl }} style={styles.preview} resizeMode="contain" />
      ) : (
        <View
          style={[styles.previewPlaceholder, { backgroundColor: def.gradient[0] }]}
        >
          <Text style={styles.previewEmoji}>{def.emoji}</Text>
        </View>
      )}
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle}>{def.title}</Text>
        <Text style={styles.cardSubtitle}>{def.subtitle}</Text>
        <TouchableOpacity
          style={[styles.downloadBtn, !dataUrl && { opacity: 0.5 }]}
          disabled={!dataUrl}
          onPress={() => dataUrl && downloadPostcard(dataUrl, `otkrytka-${def.stickerId}.png`)}
        >
          <Text style={styles.downloadBtnText}>⬇ Скачать</Text>
        </TouchableOpacity>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: { padding: 8 },
  backText: { color: '#AAA', fontSize: 22 },
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#16213E',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  heroText: { color: '#DDD', fontSize: 13, flex: 1, lineHeight: 18 },
  emptyCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    marginTop: 12,
  },
  emptyEmoji: { fontSize: 64 },
  emptyTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  emptyHint: {
    color: '#AAA',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 320,
  },
  primaryBtn: {
    backgroundColor: '#E94560',
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 50,
    marginTop: 6,
  },
  primaryBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  section: { gap: 10, marginTop: 8 },
  sectionTitle: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    gap: 0,
  },
  preview: {
    width: '100%',
    aspectRatio: 8 / 5,
    backgroundColor: '#0F1A2E',
  },
  previewPlaceholder: {
    width: '100%',
    aspectRatio: 8 / 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewEmoji: { fontSize: 80 },
  cardBody: { padding: 14, gap: 6 },
  cardTitle: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  cardSubtitle: { color: '#AAA', fontSize: 13 },
  downloadBtn: {
    backgroundColor: '#E94560',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 50,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  downloadBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  lockedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    opacity: 0.7,
  },
  lockedThumb: {
    width: 56,
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedThumbEmoji: { fontSize: 24 },
  lockedTitle: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  lockedSubtitle: { color: '#888', fontSize: 12 },
});
