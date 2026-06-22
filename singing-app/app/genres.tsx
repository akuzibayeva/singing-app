import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useSelectedSong } from '@/hooks/useSelectedSong';
import { GENRES, getGenre, getGenreSongs, type Genre } from '@/constants/genres';
import { getShopItem } from '@/constants/shop';

// Фаза 3.2 README — знакомство с жанрами. Параллельный вход с карты, не
// ломает прогрессию островов. 4 «мира» с уникальной темой, песнями из
// каталога и бесплатным костюмом-шляпой при первом заходе.

export default function GenresScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  const greetedRef = useRef(false);
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    setTimeout(
      () =>
        voice.speak('Четыре музыкальных мира! Выбери, какой попробовать.', {
          rate: 0.95,
        }),
      400,
    );
    return () => voice.stop();
  }, []);

  // Открытие мира: при первом заходе — подарок (костюм, стикер, монеты).
  const openWorld = useCallback(
    (g: Genre) => {
      const isFirst = !profile.visitedGenres.includes(g.id);
      voice.stop();

      if (isFirst) {
        const nextVisited = [...profile.visitedGenres, g.id];
        const newStickers: string[] = [];
        if (!profile.stickers.includes(g.stickerId)) newStickers.push(g.stickerId);
        if (
          nextVisited.length >= GENRES.length &&
          !profile.stickers.includes('genre-all')
        ) {
          newStickers.push('genre-all');
        }
        const nextInventory = profile.inventory.includes(g.freebieHatId)
          ? profile.inventory
          : [...profile.inventory, g.freebieHatId];
        update({
          visitedGenres: nextVisited,
          stickers: newStickers.length
            ? [...new Set([...profile.stickers, ...newStickers])]
            : profile.stickers,
          inventory: nextInventory,
          // Сразу надеваем — wow-эффект «маскот в моей шляпе».
          equipped: { ...profile.equipped, hat: g.freebieHatId },
          coins: profile.coins + 5,
        });
      }

      setActiveId(g.id);
      // Без setTimeout — iPhone Safari теряет user-gesture при задержке.
      voice.speak(g.intro, { rate: 0.95, pitch: 1.15 });
    },
    [profile, update, voice],
  );

  if (activeId) {
    const g = getGenre(activeId);
    if (!g) return null;
    return (
      <GenreWorld
        key={activeId}
        genre={g}
        onBack={() => {
          voice.stop();
          setActiveId(null);
        }}
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
        <Text style={styles.backBtnText}>← На карту</Text>
      </TouchableOpacity>

      <View style={styles.heroRow}>
        <Mascot isSpeaking={voice.isSpeaking} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Музыкальные миры</Text>
          <Text style={styles.sub}>
            Открыто: {profile.visitedGenres.length} / {GENRES.length}
          </Text>
        </View>
      </View>

      <View style={styles.grid}>
        {GENRES.map(g => {
          const visited = profile.visitedGenres.includes(g.id);
          return (
            <TouchableOpacity
              key={g.id}
              style={[
                styles.card,
                {
                  backgroundColor: g.bgSoft,
                  borderColor: visited ? g.accent : '#3A3A55',
                  borderWidth: visited ? 3 : 2,
                },
              ]}
              onPress={() => openWorld(g)}
              activeOpacity={0.85}
            >
              <Text style={styles.cardEmoji}>{g.emoji}</Text>
              <Text style={styles.cardName}>{g.name}</Text>
              {visited && (
                <View style={[styles.cardCheck, { backgroundColor: g.accent }]}>
                  <Text style={styles.cardCheckText}>✓</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.hint}>
        Первый заход в мир — подарок: шляпа маскоту и +5 ноток 🎵
      </Text>
    </ScrollView>
  );
}

interface GenreWorldProps {
  genre: Genre;
  onBack: () => void;
}

function GenreWorld({ genre, onBack }: GenreWorldProps) {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const { select } = useSelectedSong();

  const songs = useMemo(() => getGenreSongs(genre.id), [genre.id]);
  const ownsHat = profile.inventory.includes(genre.freebieHatId);
  const wearingHat = profile.equipped.hat === genre.freebieHatId;
  const hatItem = getShopItem(genre.freebieHatId);

  const toggleHat = useCallback(() => {
    if (!ownsHat) return;
    update({
      equipped: {
        ...profile.equipped,
        hat: wearingHat ? null : genre.freebieHatId,
      },
    });
  }, [ownsHat, wearingHat, genre.freebieHatId, profile.equipped, update]);

  const openSong = (songId: string) => {
    voice.stop();
    select(songId);
    router.push('/free-play' as any);
  };

  return (
    <View style={[worldStyles.root, { backgroundColor: genre.bg }]}>
      <TouchableOpacity
        style={worldStyles.backBtn}
        onPress={onBack}
        activeOpacity={0.85}
      >
        <Text style={worldStyles.backBtnText}>← К мирам</Text>
      </TouchableOpacity>

      <ScrollView contentContainerStyle={worldStyles.scroll}>
        <View style={worldStyles.heroBlock}>
          <Mascot
            isSpeaking={voice.isSpeaking}
            size={120}
            // Превью: показываем шапку даже если она не надета — мотивация.
            equippedOverride={{ hat: genre.freebieHatId }}
          />
          <Text style={worldStyles.genreEmoji}>{genre.emoji}</Text>
          <Text style={worldStyles.genreName}>{genre.name}</Text>
          <Text style={[worldStyles.description, { color: '#FFFFFFCC' }]}>
            {genre.description}
          </Text>
        </View>

        {hatItem && (
          <TouchableOpacity
            style={[
              worldStyles.hatBtn,
              { borderColor: genre.accent, backgroundColor: genre.bgSoft },
            ]}
            onPress={toggleHat}
            disabled={!ownsHat}
          >
            <Text style={worldStyles.hatEmoji}>{hatItem.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={worldStyles.hatName}>{hatItem.name}</Text>
              <Text style={[worldStyles.hatHint, { color: genre.accent }]}>
                {wearingHat
                  ? 'Надето — нажми чтобы снять'
                  : ownsHat
                    ? 'Нажми чтобы надеть на маскота'
                    : 'Заходи в мир, чтобы получить'}
              </Text>
            </View>
          </TouchableOpacity>
        )}

        <Text style={worldStyles.sectionTitle}>Песни этого мира</Text>
        {songs.length === 0 ? (
          <View style={worldStyles.emptyBox}>
            <Text style={worldStyles.emptyText}>
              Скоро здесь будут песни! Пока попробуй сочинить свою.
            </Text>
            <TouchableOpacity
              style={[worldStyles.composeBtn, { backgroundColor: genre.accent }]}
              onPress={() => {
                voice.stop();
                router.push('/compose' as any);
              }}
            >
              <Text style={worldStyles.composeBtnText}>🎶 Сочини мелодию</Text>
            </TouchableOpacity>
          </View>
        ) : (
          songs.map(s => (
            <TouchableOpacity
              key={s.id}
              style={[worldStyles.songRow, { borderColor: genre.accent + '88' }]}
              onPress={() => openSong(s.id)}
              activeOpacity={0.85}
            >
              <View style={{ flex: 1 }}>
                <Text style={worldStyles.songTitle}>{s.title}</Text>
                <Text style={worldStyles.songDesc}>{s.description}</Text>
              </View>
              <Text style={[worldStyles.songCta, { color: genre.accent }]}>▶</Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingBottom: 60,
    backgroundColor: '#1E1E2E',
    minHeight: '100%',
  },
  backBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: '#3A3A55',
    borderRadius: 12,
    marginBottom: 12,
  },
  backBtnText: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  title: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  sub: { color: '#B0B0C8', fontSize: 14, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'space-between' },
  card: {
    width: '47%',
    aspectRatio: 1,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cardEmoji: { fontSize: 64 },
  cardName: { color: '#FFF', fontSize: 16, fontWeight: '700', marginTop: 8, textAlign: 'center' },
  cardCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardCheckText: { color: '#1E1E2E', fontSize: 14, fontWeight: '800' },
  hint: { color: '#B0B0C8', fontSize: 13, marginTop: 20, textAlign: 'center' },
});

const worldStyles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 20, paddingTop: 80, paddingBottom: 60 },
  backBtn: {
    position: 'absolute',
    top: 50,
    left: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: '#00000088',
    borderRadius: 12,
    zIndex: 10,
  },
  backBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  heroBlock: { alignItems: 'center', marginBottom: 18 },
  genreEmoji: { fontSize: 56, marginTop: 6 },
  genreName: { color: '#FFF', fontSize: 26, fontWeight: '800' },
  description: { fontSize: 15, marginTop: 6, textAlign: 'center', paddingHorizontal: 10, lineHeight: 22 },
  hatBtn: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 2,
    marginBottom: 18,
  },
  hatEmoji: { fontSize: 40 },
  hatName: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  hatHint: { fontSize: 13, marginTop: 2 },
  sectionTitle: { color: '#FFF', fontSize: 16, fontWeight: '700', marginBottom: 10 },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#00000055',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
  },
  songTitle: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  songDesc: { color: '#FFFFFFAA', fontSize: 13, marginTop: 2 },
  songCta: { fontSize: 22, fontWeight: '800', marginLeft: 14 },
  emptyBox: {
    backgroundColor: '#00000055',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
  },
  emptyText: { color: '#FFF', fontSize: 14, textAlign: 'center' },
  composeBtn: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    marginTop: 10,
  },
  composeBtnText: { color: '#1E1E2E', fontSize: 15, fontWeight: '800' },
});
