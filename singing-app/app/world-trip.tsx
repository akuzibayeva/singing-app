import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { PitchBall } from '@/components/PitchBall';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { COUNTRIES, getCountry, type Country } from '@/constants/countries';
import { pitchDelta, transposeToRange } from '@/utils/pitchMatch';

// Фаза 9.3 README — путешествие по странам. Один экран с тремя «фазами»:
// select → song → finish. Маскот «прилетает» в страну, рассказывает факт,
// играет мелодию и предлагает повторить. После успешного повтора — стикер-флаг.

const HIT_TOL = 1.2;
const HOLD_MS = 500;

type Phase = 'select' | 'intro' | 'listen' | 'sing' | 'done';

export default function WorldTripScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const player = useVoicePlayer('flute');
  const [countryId, setCountryId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('select');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [done, setDone] = useState<boolean[]>([]);
  const phaseRef = useRef<Phase>('select');
  phaseRef.current = phase;
  const currentIdxRef = useRef(0);
  currentIdxRef.current = currentIdx;
  const holdStartRef = useRef<number | null>(null);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  useEffect(() => {
    player.preload();
  }, []);

  const country = countryId ? getCountry(countryId) : null;

  // Транспонируем мелодию под голос ребёнка (октавами, чтобы лирика сходилась).
  const tunedNotes = useMemo(() => {
    if (!country) return [];
    return transposeToRange(country.notes.map(n => ({ ...n })), profile.vocalRange);
  }, [country, profile.vocalRange]);

  const handlePitch = useCallback((p: PitchData | null) => {
    if (phaseRef.current !== 'sing') return;
    const note = tunedNotes[currentIdxRef.current];
    if (!note) return;
    const onTarget = p !== null && Math.abs(pitchDelta(p.midi, note.midi)) <= HIT_TOL;
    if (onTarget) {
      if (holdStartRef.current === null) holdStartRef.current = Date.now();
      const held = Date.now() - holdStartRef.current;
      if (held >= HOLD_MS) {
        holdStartRef.current = null;
        const idx = currentIdxRef.current;
        setDone(prev => {
          const next = [...prev];
          next[idx] = true;
          return next;
        });
        if (idx + 1 >= tunedNotes.length) {
          finishCountry();
        } else {
          setCurrentIdx(idx + 1);
        }
      }
    } else {
      holdStartRef.current = null;
    }
  }, [tunedNotes]);

  const { isListening, pitch, start, stop } = useAudioPitch(handlePitch);

  const pickCountry = useCallback(
    (c: Country) => {
      voice.stop();
      setCountryId(c.id);
      setPhase('intro');
      setCurrentIdx(0);
      setDone(new Array(c.notes.length).fill(false));
      // Без setTimeout — iPhone Safari теряет user-gesture при задержке.
      voice.speak(`Прилетели в ${c.name}! ${c.fact}`, { rate: 0.95 });
    },
    [voice],
  );

  const playMelody = useCallback(async () => {
    if (!country) return;
    voice.stop();
    setPhase('listen');
    // Маскот «поёт» песню: на каждую ноту параллельно играет инструмент
    // и произносит слог-лирику через TTS. Это делает звучание похожим на
    // настоящую песню (без скачивания MP3 из интернета). Высоту голоса
    // маскота слегка двигаем за нотой — чтобы было ощущение мелодии.
    for (let i = 0; i < tunedNotes.length; i++) {
      setCurrentIdx(i);
      const n = tunedNotes[i];
      player.play(n.midi, 0.9);
      // pitch для TTS примерно соответствует midi-смещению: чем выше нота,
      // тем выше голос. Базовая нота — около C4 (midi 60).
      const ttsPitch = Math.max(0.5, Math.min(2.0, 0.85 + (n.midi - 60) * 0.04));
      if (n.lyric) {
        voice.speak(n.lyric, { rate: 0.85, pitch: ttsPitch });
      }
      await new Promise(r => setTimeout(r, 900));
    }
    setCurrentIdx(0);
    setPhase('intro');
  }, [country, player, tunedNotes, voice]);

  const beginSing = useCallback(async () => {
    voice.stop();
    setCurrentIdx(0);
    setDone(new Array(tunedNotes.length).fill(false));
    setPhase('sing');
    phaseRef.current = 'sing';
    holdStartRef.current = null;
    if (!isListening) await start();
  }, [isListening, start, tunedNotes.length, voice]);

  const finishCountry = useCallback(() => {
    if (!country) return;
    stop();
    setPhase('done');
    phaseRef.current = 'done';
    const visited = [...new Set([...profile.visitedCountries, country.id])];
    const newStickers: string[] = [];
    if (!profile.stickers.includes(country.stickerId)) newStickers.push(country.stickerId);
    const allVisited = COUNTRIES.every(c => visited.includes(c.id));
    if (allVisited && !profile.stickers.includes('world-explorer')) {
      newStickers.push('world-explorer');
    }
    update({
      visitedCountries: visited,
      stickers: newStickers.length
        ? [...new Set([...profile.stickers, ...newStickers])]
        : profile.stickers,
      coins: profile.coins + 5,
    });
    voice.speak(`Спасибо, ${country.name}! Полетели дальше?`, { rate: 0.95, pitch: 1.2 });
  }, [country, profile, stop, update, voice]);

  const backToMap = () => {
    voice.stop();
    stop();
    setCountryId(null);
    setPhase('select');
  };

  if (phase === 'select') {
    return <CountrySelect profile={profile} onPick={pickCountry} />;
  }

  if (!country) return null;
  const currentNote = tunedNotes[currentIdx];

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={backToMap} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {country.flag} {country.name}
        </Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.mascotRow}>
        <Mascot
          isSpeaking={voice.isSpeaking}
          emotion={phase === 'sing' ? 'singing' : phase === 'done' ? 'cheering' : 'happy'}
          size={64}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.cityLabel}>📍 {country.city}</Text>
          <Text style={styles.factText}>{country.fact}</Text>
        </View>
      </View>

      <View style={styles.songCard}>
        <Text style={styles.songTitle}>🎵 {country.songTitle}</Text>
        <View style={styles.lyricsRow}>
          {tunedNotes.map((n, i) => (
            <View
              key={i}
              style={[
                styles.lyricChip,
                i === currentIdx && phase === 'sing' && styles.lyricChipCurrent,
                done[i] && styles.lyricChipDone,
              ]}
            >
              <Text style={styles.lyricText}>{n.lyric}</Text>
            </View>
          ))}
        </View>
      </View>

      {phase === 'sing' && currentNote && (
        <View style={styles.ballWrap}>
          <PitchBall
            targetMidi={currentNote.midi}
            currentMidi={pitch?.midi ?? null}
            matchLevel={
              pitch && Math.abs(pitchDelta(pitch.midi, currentNote.midi)) <= HIT_TOL
                ? 'hit'
                : pitch
                  ? 'close'
                  : 'idle'
            }
            isListening={isListening}
            targetLabel={currentNote.lyric}
            targetEmoji="🎯"
            height={220}
            rangeMin={Math.min(...tunedNotes.map(n => n.midi)) - 4}
            rangeMax={Math.max(...tunedNotes.map(n => n.midi)) + 4}
            hitTolerance={HIT_TOL}
            closeTolerance={HIT_TOL + 1.4}
          />
        </View>
      )}

      {phase === 'done' && (
        <View style={styles.doneCard}>
          <Text style={styles.doneEmoji}>{country.flag}</Text>
          <Text style={styles.doneTitle}>Спасибо, {country.name}!</Text>
          <Text style={styles.doneSub}>+1 флаг в коллекцию · +5 🎵</Text>
        </View>
      )}

      {(phase === 'intro' || phase === 'listen') && (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.btn, styles.btnSecondary]}
            onPress={playMelody}
            disabled={phase === 'listen'}
          >
            <Text style={styles.btnText}>
              {phase === 'listen' ? '🔊 Играю...' : '🔊 Послушать'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btn} onPress={beginSing}>
            <Text style={styles.btnText}>🎙 Спой</Text>
          </TouchableOpacity>
        </View>
      )}

      {phase === 'done' && (
        <View style={styles.actionsRow}>
          <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={backToMap}>
            <Text style={styles.btnText}>🗺 Другая страна</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.btn}
            onPress={() => {
              voice.stop();
              router.replace('/(tabs)' as any);
            }}
          >
            <Text style={styles.btnText}>🏠 Готово</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

function CountrySelect({
  profile,
  onPick,
}: {
  profile: ReturnType<typeof useUserProfile>['profile'];
  onPick: (c: Country) => void;
}) {
  const voice = useMascotVoice();
  const greetedRef = useRef(false);

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          'Выбирай страну — полетим туда! Я расскажу про их музыку.',
          { rate: 0.95 },
        ),
      500,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        <Text style={styles.headerTitle}>Путешествие</Text>
        <View style={styles.visitedPill}>
          <Text style={styles.visitedText}>
            {profile.visitedCountries.length} / {COUNTRIES.length}
          </Text>
        </View>
      </View>

      <View style={styles.heroRow}>
        <Mascot isSpeaking={voice.isSpeaking} emotion="happy" size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>Куда летим? 🌍</Text>
          <Text style={styles.heroSub}>Каждая страна — своя мелодия</Text>
        </View>
      </View>

      <View style={styles.countriesGrid}>
        {COUNTRIES.map(c => {
          const visited = profile.visitedCountries.includes(c.id);
          return (
            <TouchableOpacity
              key={c.id}
              style={[styles.countryCard, visited && styles.countryCardVisited]}
              onPress={() => onPick(c)}
              activeOpacity={0.85}
            >
              <Text style={styles.countryFlag}>{c.flag}</Text>
              <Text style={styles.countryName}>{c.name}</Text>
              <Text style={styles.countryCity} numberOfLines={1}>
                {c.city}
              </Text>
              {visited && (
                <View style={styles.visitedBadge}>
                  <Text style={styles.visitedBadgeText}>✓</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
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
  visitedPill: {
    backgroundColor: '#3A2F0A',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#FFD70066',
  },
  visitedText: { color: '#FFD700', fontSize: 14, fontWeight: '800' },
  heroRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#16213E', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#2A2A4A',
  },
  heroTitle: { color: '#FFD700', fontSize: 18, fontWeight: '800' },
  heroSub: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 2 },
  countriesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  countryCard: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderColor: '#2A2A4A',
    minHeight: 110,
    position: 'relative',
  },
  countryCardVisited: { borderColor: '#2ECC71', backgroundColor: '#1F3A2A' },
  countryFlag: { fontSize: 40 },
  countryName: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  countryCity: { color: '#888', fontSize: 11 },
  visitedBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#2ECC71',
    alignItems: 'center',
    justifyContent: 'center',
  },
  visitedBadgeText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  mascotRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#16213E', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#2A2A4A',
  },
  cityLabel: { color: '#FFD700', fontSize: 13, fontWeight: '800' },
  factText: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 2, lineHeight: 18 },
  songCard: {
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 8,
  },
  songTitle: { color: '#FFD700', fontSize: 14, fontWeight: '800' },
  lyricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  lyricChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#0F1A2E',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  lyricChipCurrent: { backgroundColor: '#3A2F0A', borderColor: '#FFD700' },
  lyricChipDone: { backgroundColor: '#1F3A2A', borderColor: '#2ECC71' },
  lyricText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  ballWrap: { alignItems: 'center' },
  doneCard: {
    backgroundColor: '#1F3A2A',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    gap: 6,
    borderWidth: 2,
    borderColor: '#2ECC71',
  },
  doneEmoji: { fontSize: 60 },
  doneTitle: { color: '#2ECC71', fontSize: 20, fontWeight: '800' },
  doneSub: { color: '#FFF', fontSize: 13, fontWeight: '600' },
  actionsRow: {
    flexDirection: 'row', gap: 10, justifyContent: 'center', flexWrap: 'wrap',
  },
  btn: {
    backgroundColor: '#E94560', borderRadius: 50,
    paddingHorizontal: 22, paddingVertical: 12,
    minWidth: 140, alignItems: 'center',
  },
  btnSecondary: {
    backgroundColor: '#16213E', borderWidth: 1, borderColor: '#2A2A4A',
  },
  btnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
});
