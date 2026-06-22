import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useKaraoke } from '@/hooks/useKaraoke';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { SONGS, type Song } from '@/constants/songs';
import { getAvatar } from '@/constants/familyAvatars';

// Фаза 4.3 README — вызов другу/тёте. Локальный режим: ребёнок и взрослый
// поют ОДНУ песню по очереди на одном устройстве, в конце сравнение очков.
// Никаких «оба плохо» — README просит, чтобы никто не проигрывал.

type Phase = 'setup' | 'pickAdult' | 'childIntro' | 'childSinging' | 'handoff' | 'adultSinging' | 'results';

interface ChallengeResult {
  scoreChild: number;
  scoreAdult: number;
}

export default function ChallengeScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();

  const [songId, setSongId] = useState<string | null>(null);
  const [adultId, setAdultId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('setup');
  const [result, setResult] = useState<ChallengeResult>({ scoreChild: 0, scoreAdult: 0 });

  const song = useMemo<Song>(
    () => SONGS.find(s => s.id === songId) ?? SONGS[0],
    [songId],
  );
  const karaoke = useKaraoke(song);
  const phaseRef = useRef<Phase>('setup');
  phaseRef.current = phase;

  const handlePitch = useCallback(
    (p: PitchData | null) => {
      if (phaseRef.current === 'childSinging' || phaseRef.current === 'adultSinging') {
        if (karaoke.state.isPlaying) karaoke.registerPitch(p?.midi ?? null);
      }
    },
    [karaoke],
  );
  const audio = useAudioPitch(handlePitch);

  // Когда karaoke закончил — фиксируем счёт текущего «исполнителя» и идём дальше.
  useEffect(() => {
    if (!karaoke.state.finished) return;
    audio.stop();
    if (phase === 'childSinging') {
      const sc = karaoke.state.score;
      setResult(r => ({ ...r, scoreChild: sc }));
      setPhase('handoff');
      voice.speak('Молодец! Теперь передай телефон!', { rate: 0.95, pitch: 1.2 });
    } else if (phase === 'adultSinging') {
      const sc = karaoke.state.score;
      const adult = profile.familyMembers.find(m => m.id === adultId);
      const finalChild = result.scoreChild;
      const newStickers: string[] = [];
      if (!profile.stickers.includes('family-challenge')) newStickers.push('family-challenge');
      update({
        coins: profile.coins + 3,
        stickers: newStickers.length
          ? [...new Set([...profile.stickers, ...newStickers])]
          : profile.stickers,
      });
      setResult(r => ({ ...r, scoreAdult: sc }));
      setPhase('results');
      voice.speak(
        `${profile.name || 'Ты'} — ${finalChild}%, ${adult?.name ?? 'Друг'} — ${sc}%. Вы оба супер!`,
        { rate: 0.95, pitch: 1.2 },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [karaoke.state.finished]);

  useEffect(() => {
    return () => {
      voice.stop();
      audio.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startChildRound = async () => {
    voice.stop();
    setPhase('childIntro');
    voice.speak(
      `Сначала ты, ${profile.name || 'певец'}! Песня «${song.title}». Готов?`,
      { rate: 0.95 },
    );
  };

  const goChildSinging = async () => {
    voice.stop();
    if (!audio.isListening) await audio.start();
    setPhase('childSinging');
    karaoke.play();
  };

  const startAdultRound = async () => {
    voice.stop();
    const adult = profile.familyMembers.find(m => m.id === adultId);
    voice.speak(`${adult?.name ?? 'Друг'}, твоя очередь! Та же песня — «${song.title}».`, {
      rate: 0.95,
    });
    if (!audio.isListening) await audio.start();
    setPhase('adultSinging');
    karaoke.play();
  };

  const reset = () => {
    voice.stop();
    audio.stop();
    setResult({ scoreChild: 0, scoreAdult: 0 });
    setSongId(null);
    setAdultId(null);
    setPhase('setup');
  };

  // ---- Render --------------------------------------------------------

  if (phase === 'setup') {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>← Назад</Text>
        </TouchableOpacity>
        <View style={styles.heroRow}>
          <Mascot isSpeaking={voice.isSpeaking} size={64} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Вызов другу 🏆</Text>
            <Text style={styles.sub}>Выбери песню — споёте по очереди!</Text>
          </View>
        </View>
        <Text style={styles.sectionTitle}>Какую песню?</Text>
        {SONGS.filter(s => !s.isDuet).map(s => (
          <TouchableOpacity
            key={s.id}
            style={[styles.songRow, songId === s.id && styles.songRowActive]}
            onPress={() => setSongId(s.id)}
          >
            <Text style={styles.songTitle}>{s.title}</Text>
            <Text style={styles.songDesc}>{s.description}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.bigBtn, !songId && styles.bigBtnDisabled]}
          disabled={!songId}
          onPress={() => setPhase('pickAdult')}
        >
          <Text style={styles.bigBtnText}>Дальше →</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  if (phase === 'pickAdult') {
    if (profile.familyMembers.length === 0) {
      return (
        <View style={styles.fullCenter}>
          <Mascot size={96} emotion="idle" />
          <Text style={styles.title}>Сначала добавь семью</Text>
          <Text style={styles.sub}>В разделе «Семья» нажми «+ Добавить родственника».</Text>
          <TouchableOpacity style={styles.bigBtn} onPress={() => router.replace('/family' as any)}>
            <Text style={styles.bigBtnText}>В семью →</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <TouchableOpacity style={styles.backBtn} onPress={() => setPhase('setup')}>
          <Text style={styles.backBtnText}>← Назад</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Кому бросаешь вызов?</Text>
        <Text style={styles.sub}>Выбери, кто будет соревноваться с тобой</Text>
        <View style={styles.memberGrid}>
          {profile.familyMembers.map(m => {
            const av = getAvatar(m.avatarId);
            return (
              <TouchableOpacity
                key={m.id}
                style={[styles.memberCard, adultId === m.id && styles.memberCardActive]}
                onPress={() => setAdultId(m.id)}
              >
                <Text style={styles.memberEmoji}>{av?.emoji ?? '🙂'}</Text>
                <Text style={styles.memberName}>{m.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TouchableOpacity
          style={[styles.bigBtn, !adultId && styles.bigBtnDisabled]}
          disabled={!adultId}
          onPress={startChildRound}
        >
          <Text style={styles.bigBtnText}>Начнём с меня! 🎤</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  if (phase === 'childIntro') {
    return (
      <View style={styles.fullCenter}>
        <Mascot size={120} emotion="cheering" isSpeaking={voice.isSpeaking} />
        <Text style={styles.bigCallout}>Сначала {profile.name || 'ты'}!</Text>
        <Text style={[styles.sub, { textAlign: 'center' }]}>Песня: {song.title}</Text>
        <TouchableOpacity style={styles.bigBtn} onPress={goChildSinging}>
          <Text style={styles.bigBtnText}>Поехали 🎤</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (phase === 'childSinging' || phase === 'adultSinging') {
    const currentNote = karaoke.state.current;
    const performerName =
      phase === 'childSinging'
        ? profile.name || 'Ты'
        : profile.familyMembers.find(m => m.id === adultId)?.name ?? 'Друг';
    return (
      <View style={styles.fullCenter}>
        <Text style={styles.bigCallout}>{performerName} поёт</Text>
        {currentNote ? (
          <Text style={styles.lyric}>{currentNote.lyric}</Text>
        ) : (
          <Text style={styles.lyric}> </Text>
        )}
        <Text style={styles.hint}>
          Очки: {karaoke.state.hits.filter(Boolean).length} / {song.notes.filter(n => !n.byMascot).length}
        </Text>
      </View>
    );
  }

  if (phase === 'handoff') {
    const adult = profile.familyMembers.find(m => m.id === adultId);
    const av = adult ? getAvatar(adult.avatarId) : undefined;
    return (
      <View style={styles.fullCenter}>
        <Mascot size={120} emotion="happy" />
        <Text style={styles.bigCallout}>Ты — {result.scoreChild}%</Text>
        <Text style={[styles.sub, { textAlign: 'center', marginTop: 6 }]}>
          Передай телефон!
        </Text>
        <View style={{ alignItems: 'center', marginTop: 14 }}>
          <Text style={{ fontSize: 64 }}>{av?.emoji ?? '🙂'}</Text>
          <Text style={styles.memberName}>{adult?.name}</Text>
        </View>
        <TouchableOpacity style={styles.bigBtn} onPress={startAdultRound}>
          <Text style={styles.bigBtnText}>Моя очередь 🎤</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // results
  const adult = profile.familyMembers.find(m => m.id === adultId);
  const av = adult ? getAvatar(adult.avatarId) : undefined;
  const diff = Math.abs(result.scoreChild - result.scoreAdult);
  const compare =
    diff < 5
      ? 'почти ровно!'
      : result.scoreChild > result.scoreAdult
        ? `${profile.name || 'Ты'} чуть точнее`
        : `${adult?.name ?? 'Друг'} чуть точнее`;
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.heroRow}>
        <Mascot isSpeaking={voice.isSpeaking} size={80} emotion="cheering" />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Оба супер! 🎉</Text>
          <Text style={styles.sub}>{compare}</Text>
        </View>
      </View>
      <View style={styles.resultRow}>
        <View style={[styles.resultCard, { borderColor: '#2ECC71AA' }]}>
          <Text style={{ fontSize: 40 }}>🧒</Text>
          <Text style={[styles.resultName, { color: '#2ECC71' }]}>
            {profile.name || 'Ты'}
          </Text>
          <Text style={styles.resultScore}>{result.scoreChild}%</Text>
        </View>
        <View style={[styles.resultCard, { borderColor: '#3498DBAA' }]}>
          <Text style={{ fontSize: 40 }}>{av?.emoji ?? '🙂'}</Text>
          <Text style={[styles.resultName, { color: '#3498DB' }]}>
            {adult?.name ?? 'Друг'}
          </Text>
          <Text style={styles.resultScore}>{result.scoreAdult}%</Text>
        </View>
      </View>
      <TouchableOpacity style={styles.bigBtn} onPress={reset}>
        <Text style={styles.bigBtnText}>Ещё песню 🔁</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.bigBtn, { backgroundColor: '#3A3A55' }]}
        onPress={() => router.back()}
      >
        <Text style={styles.bigBtnText}>Готово</Text>
      </TouchableOpacity>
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
  fullCenter: {
    flex: 1,
    backgroundColor: '#1E1E2E',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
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
  sectionTitle: { color: '#FFF', fontSize: 16, fontWeight: '700', marginTop: 14, marginBottom: 10 },
  songRow: {
    backgroundColor: '#2C2C42',
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 2,
    borderColor: '#3A3A55',
  },
  songRowActive: { borderColor: '#FFD700' },
  songTitle: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  songDesc: { color: '#B0B0C8', fontSize: 13, marginTop: 2 },
  memberGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  memberCard: {
    width: 90,
    paddingVertical: 12,
    backgroundColor: '#2C2C42',
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#3A3A55',
  },
  memberCardActive: { borderColor: '#FFD700' },
  memberEmoji: { fontSize: 36 },
  memberName: { color: '#FFF', fontSize: 13, fontWeight: '700', marginTop: 4 },
  bigBtn: {
    backgroundColor: '#E94560',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 22,
  },
  bigBtnDisabled: { opacity: 0.4 },
  bigBtnText: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  bigCallout: { color: '#FFD700', fontSize: 28, fontWeight: '900', textAlign: 'center' },
  lyric: { color: '#FFF', fontSize: 38, fontWeight: '800', marginTop: 18 },
  hint: { color: '#888', fontSize: 14, marginTop: 12 },
  resultRow: { flexDirection: 'row', gap: 12, marginTop: 12 },
  resultCard: {
    flex: 1,
    backgroundColor: '#2C2C42',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 2,
  },
  resultName: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  resultScore: { color: '#FFF', fontSize: 32, fontWeight: '900', marginTop: 6 },
});
