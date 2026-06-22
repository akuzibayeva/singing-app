import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { INSTRUMENTS, getInstrument, type Instrument } from '@/constants/instruments';

// Фаза 3.3 README — музыкальная энциклопедия инструментов. Два режима:
// select → detail. На detail монтируется отдельный <Detail key={id} /> — это
// нужно потому, что useVoicePlayer фиксирует инструмент при создании, и
// смена id в одной mount'нутой копии не пересоздаст soundfont-player.

export default function InstrumentsScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  // Один раз поприветствовать при заходе в энциклопедию.
  const greetedRef = useRef(false);
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          'Это музыкальная энциклопедия! Нажми на любой инструмент и послушай, как он звучит.',
          { rate: 0.95 },
        ),
      500,
    );
    return () => {
      clearTimeout(t);
      voice.stop();
    };
  }, []);

  const onHeard = useCallback(
    (id: string) => {
      if (profile.instrumentsHeard.includes(id)) return;
      const heard = [...profile.instrumentsHeard, id];
      const newStickers: string[] = [];
      if (!profile.stickers.includes('instrument-first')) {
        newStickers.push('instrument-first');
      }
      if (heard.length >= INSTRUMENTS.length && !profile.stickers.includes('instrument-all')) {
        newStickers.push('instrument-all');
      }
      update({
        instrumentsHeard: heard,
        stickers: newStickers.length
          ? [...new Set([...profile.stickers, ...newStickers])]
          : profile.stickers,
        coins: profile.coins + 2,
      });
    },
    [profile, update],
  );

  if (activeId) {
    const inst = getInstrument(activeId);
    if (!inst) return null;
    return (
      <Detail
        key={activeId}
        instrument={inst}
        onHeard={() => onHeard(activeId)}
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
          <Text style={styles.title}>Энциклопедия инструментов</Text>
          <Text style={styles.sub}>
            Послушал: {profile.instrumentsHeard.length} / {INSTRUMENTS.length}
          </Text>
        </View>
      </View>

      <View style={styles.grid}>
        {INSTRUMENTS.map(inst => {
          const heard = profile.instrumentsHeard.includes(inst.id);
          return (
            <TouchableOpacity
              key={inst.id}
              style={[styles.card, heard && styles.cardHeard]}
              onPress={() => setActiveId(inst.id)}
              activeOpacity={0.85}
            >
              <Text style={styles.cardEmoji}>{inst.emoji}</Text>
              <Text style={styles.cardName}>{inst.name}</Text>
              {heard && (
                <View style={styles.cardCheck}>
                  <Text style={styles.cardCheckText}>✓</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </ScrollView>
  );
}

interface DetailProps {
  instrument: Instrument;
  onHeard: () => void;
  onBack: () => void;
}

function Detail({ instrument, onHeard, onBack }: DetailProps) {
  const voice = useMascotVoice();
  const player = useVoicePlayer(instrument.id);
  const [isPlaying, setIsPlaying] = useState(false);
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Прелоад soundfont, чтобы первое нажатие «Сыграть» не висело.
  useEffect(() => {
    player.preload();
  }, []);

  // Маскот рассказывает про инструмент при заходе на детальную карточку.
  // Чуть позже — играем демо, чтобы голос и звук не накладывались.
  const introRef = useRef(false);
  useEffect(() => {
    if (introRef.current) return;
    introRef.current = true;
    voice.speak(instrument.description, { rate: 0.95, pitch: 1.15 });
  }, []);

  const clearTimers = () => {
    timeoutsRef.current.forEach(t => clearTimeout(t));
    timeoutsRef.current = [];
  };

  const playDemo = useCallback(async () => {
    if (isPlaying) return;
    clearTimers();
    voice.stop();
    setIsPlaying(true);
    await player.preload();

    let cursor = 0;
    let endsAtMs = 0;
    for (const note of instrument.demo) {
      // Если startAtMs задан — используем его, иначе складываем по
      // длительности предыдущей ноты (последовательное проигрывание).
      const at = note.startAtMs ?? cursor;
      const t = setTimeout(() => {
        player.play(note.midi, note.durationSec);
      }, at);
      timeoutsRef.current.push(t);
      cursor = at + Math.round(note.durationSec * 1000);
      endsAtMs = Math.max(endsAtMs, at + Math.round(note.durationSec * 1000));
    }

    const finish = setTimeout(() => {
      setIsPlaying(false);
      onHeard();
    }, endsAtMs + 200);
    timeoutsRef.current.push(finish);
  }, [instrument, isPlaying, player, voice, onHeard]);

  useEffect(() => {
    return () => {
      clearTimers();
      voice.stop();
    };
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Все инструменты</Text>
      </TouchableOpacity>

      <View style={styles.detailHero}>
        <Mascot isSpeaking={voice.isSpeaking} size={96} />
        <Text style={styles.detailEmoji}>{instrument.emoji}</Text>
        <Text style={styles.detailName}>{instrument.name}</Text>
      </View>

      <View style={styles.detailCard}>
        <Text style={styles.detailDesc}>{instrument.description}</Text>
      </View>

      <TouchableOpacity
        style={[styles.playBtn, isPlaying && styles.playBtnActive]}
        onPress={playDemo}
        disabled={isPlaying || player.loading}
        activeOpacity={0.85}
      >
        <Text style={styles.playBtnText}>
          {player.loading
            ? '⏳ Готовим звук...'
            : isPlaying
              ? '🎵 Играет...'
              : '▶ Послушать'}
        </Text>
      </TouchableOpacity>

      <View style={styles.hintCard}>
        <Text style={styles.hintTitle}>💡 Попробуй сам</Text>
        <Text style={styles.hintText}>{instrument.imitateHint}</Text>
      </View>
    </ScrollView>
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
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 18,
  },
  title: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  sub: { color: '#B0B0C8', fontSize: 14, marginTop: 4 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    justifyContent: 'space-between',
  },
  card: {
    width: '47%',
    aspectRatio: 1,
    backgroundColor: '#2C2C42',
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#3A3A55',
    position: 'relative',
  },
  cardHeard: { borderColor: '#2ECC71' },
  cardEmoji: { fontSize: 56 },
  cardName: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  cardCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#2ECC71',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardCheckText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  detailHero: { alignItems: 'center', marginVertical: 10 },
  detailEmoji: { fontSize: 96, marginTop: 8 },
  detailName: {
    color: '#FFF',
    fontSize: 28,
    fontWeight: '800',
    marginTop: 4,
  },
  detailCard: {
    backgroundColor: '#2C2C42',
    borderRadius: 16,
    padding: 18,
    marginVertical: 16,
  },
  detailDesc: { color: '#E0E0F0', fontSize: 16, lineHeight: 24 },
  playBtn: {
    backgroundColor: '#E94560',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
  },
  playBtnActive: { backgroundColor: '#27AE60' },
  playBtnText: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  hintCard: {
    backgroundColor: '#3A3A55',
    borderRadius: 16,
    padding: 16,
    marginTop: 18,
    borderLeftWidth: 4,
    borderLeftColor: '#F1C40F',
  },
  hintTitle: { color: '#F1C40F', fontSize: 14, fontWeight: '700' },
  hintText: { color: '#FFF', fontSize: 15, lineHeight: 22, marginTop: 6 },
});
