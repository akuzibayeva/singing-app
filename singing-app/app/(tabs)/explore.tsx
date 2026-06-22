import { useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SONGS, type Song } from '@/constants/songs';
import { useSelectedSong } from '@/hooks/useSelectedSong';
import { useMascotVoice } from '@/hooks/useMascotVoice';

const DIFFICULTY_LABEL: Record<Song['difficulty'], string> = {
  easy: 'Легко',
  medium: 'Средне',
  hard: 'Сложно',
};

const DIFFICULTY_COLOR: Record<Song['difficulty'], string> = {
  easy: '#2ECC71',
  medium: '#F5A623',
  hard: '#E74C3C',
};

function songDurationSec(song: Song): number {
  if (song.notes.length === 0) return 0;
  const last = song.notes[song.notes.length - 1];
  return Math.round((last.start + last.duration) / 1000);
}

export default function CatalogScreen() {
  const { song: selected, select } = useSelectedSong();
  const voice = useMascotVoice();
  const greetedRef = useRef(false);

  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () => voice.speak('Выбери песню — нажми на неё, и попробуем спеть!'),
      500,
    );
    return () => clearTimeout(t);
  }, []);

  const handleSelect = (id: string, title: string) => {
    voice.speak(`Поём «${title}»!`);
    select(id);
    router.push('/free-play' as any);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Каталог песен</Text>
      <Text style={styles.subtitle}>Выбери песню для караоке</Text>

      {SONGS.map(s => {
        const isSelected = s.id === selected.id;
        return (
          <TouchableOpacity
            key={s.id}
            style={[styles.card, isSelected && styles.cardSelected]}
            onPress={() => handleSelect(s.id, s.title)}
            activeOpacity={0.7}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{s.title}</Text>
              <View
                style={[
                  styles.difficultyBadge,
                  { backgroundColor: DIFFICULTY_COLOR[s.difficulty] },
                ]}
              >
                <Text style={styles.difficultyText}>{DIFFICULTY_LABEL[s.difficulty]}</Text>
              </View>
            </View>
            <Text style={styles.cardDesc}>{s.description}</Text>
            <View style={styles.cardMeta}>
              <Text style={styles.metaText}>♪ {s.notes.length} нот</Text>
              <Text style={styles.metaText}>⏱ {songDurationSec(s)} сек</Text>
              <Text style={styles.metaText}>♩ = {s.bpm}</Text>
            </View>
            {isSelected && <Text style={styles.selectedBadge}>● Выбрано</Text>}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#1A1A2E',
    padding: 24,
    paddingTop: 60,
    gap: 14,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 14,
    color: '#AAAAAA',
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#16213E',
    padding: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
    gap: 8,
  },
  cardSelected: {
    borderColor: '#E94560',
    backgroundColor: '#231432',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
    flex: 1,
  },
  cardDesc: {
    color: '#AAA',
    fontSize: 13,
  },
  cardMeta: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 4,
  },
  metaText: {
    color: '#888',
    fontSize: 12,
  },
  difficultyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
  },
  difficultyText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  selectedBadge: {
    color: '#E94560',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
});
