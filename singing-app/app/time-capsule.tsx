import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTimeCapsule, type CapsuleEntry } from '@/hooks/useTimeCapsule';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { Mascot } from '@/components/Mascot';

const MONTH_RU = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_RU[m - 1]} ${y}`;
}

function ageLabel(createdAt: number): string {
  const days = Math.floor((Date.now() - createdAt) / 86400000);
  if (days < 1) return 'сегодня';
  if (days < 7) return `${days} дн. назад`;
  if (days < 30) return `${Math.floor(days / 7)} нед. назад`;
  const months = Math.floor(days / 30);
  return months === 1 ? '1 месяц назад' : `${months} мес. назад`;
}

export default function TimeCapsuleScreen() {
  const { profile } = useUserProfile();
  const voice = useMascotVoice();
  const capsule = useTimeCapsule();
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const greetedRef = useRef(false);
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(() => {
      if (capsule.entries.length === 0) {
        voice.speak(
          `Здесь будут твои записи из прошлого, ${profile.name}. Пой в караоке — и каждый месяц одна запись сохранится сюда!`,
          { rate: 0.95 },
        );
      } else {
        voice.speak(`Это твои записи из прошлого, ${profile.name}. Послушай, как ты пела раньше!`, { rate: 0.95 });
      }
    }, 400);
    return () => {
      clearTimeout(t);
      voice.stop();
      audioRef.current?.pause();
    };
  }, []);

  const play = (entry: CapsuleEntry) => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setPlayingId(null);
      audioRef.current.onpause = () => setPlayingId(null);
    }
    if (audioRef.current.src !== entry.dataUrl) {
      audioRef.current.src = entry.dataUrl;
    }
    audioRef.current.play().then(() => setPlayingId(entry.id)).catch(() => {});
  };

  const pause = () => {
    audioRef.current?.pause();
    setPlayingId(null);
  };

  const remove = (entry: CapsuleEntry) => {
    if (typeof window !== 'undefined') {
      const ok = window.confirm?.(`Удалить запись из ${monthLabel(entry.month)}?`);
      if (!ok) return;
    }
    if (playingId === entry.id) {
      audioRef.current?.pause();
      setPlayingId(null);
    }
    capsule.remove(entry.id);
  };

  const download = (entry: CapsuleEntry) => {
    if (typeof document === 'undefined') return;
    const a = document.createElement('a');
    a.href = entry.dataUrl;
    a.download = `capsule-${entry.month}.mp3`;
    a.click();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Капсула времени</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.hero}>
        <Mascot isSpeaking={voice.isSpeaking} size={64} emotion="idle" />
        <Text style={styles.heroText}>
          Одна запись из караоке сохраняется каждый месяц. Через год можно услышать, как голос изменился!
        </Text>
      </View>

      {capsule.entries.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyEmoji}>📭</Text>
          <Text style={styles.emptyTitle}>Капсула пока пустая</Text>
          <Text style={styles.emptyHint}>
            Зайди в караоке и нажми «Запись» — первая запись месяца автоматически попадёт сюда.
          </Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => router.push('/(tabs)/explore' as any)}
          >
            <Text style={styles.primaryBtnText}>🎤 В караоке</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.list}>
          {capsule.entries.map(entry => {
            const isPlaying = playingId === entry.id;
            const seconds = Math.round(entry.durationMs / 1000);
            return (
              <View key={entry.id} style={styles.entryCard}>
                <View style={styles.entryHeader}>
                  <Text style={styles.entryMonth}>{monthLabel(entry.month)}</Text>
                  <Text style={styles.entryAge}>{ageLabel(entry.createdAt)}</Text>
                </View>
                {entry.songTitle && (
                  <Text style={styles.entrySong}>«{entry.songTitle}»</Text>
                )}
                <Text style={styles.entryMeta}>⏱ {seconds} сек</Text>
                <View style={styles.entryControls}>
                  <TouchableOpacity
                    style={[styles.iconBtn, isPlaying && styles.iconBtnActive]}
                    onPress={() => (isPlaying ? pause() : play(entry))}
                  >
                    <Text style={styles.iconBtnText}>{isPlaying ? '⏸' : '▶'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => download(entry)}>
                    <Text style={styles.iconBtnText}>⬇</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => remove(entry)}>
                    <Text style={[styles.iconBtnText, { color: '#E94560' }]}>✕</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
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
    marginTop: 8,
  },
  primaryBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  list: { gap: 10 },
  entryCard: {
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 6,
  },
  entryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  entryMonth: { color: '#FFD700', fontSize: 18, fontWeight: '700' },
  entryAge: { color: '#888', fontSize: 12 },
  entrySong: { color: '#DDD', fontSize: 13, fontStyle: 'italic' },
  entryMeta: { color: '#888', fontSize: 12 },
  entryControls: { flexDirection: 'row', gap: 8, marginTop: 6 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: { backgroundColor: '#E94560' },
  iconBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
