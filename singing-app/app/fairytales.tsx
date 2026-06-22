import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { PitchBall } from '@/components/PitchBall';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { FAIRYTALES, getTale, type FairyTale } from '@/constants/fairytales';
import { pitchDelta, transposeToRange } from '@/utils/pitchMatch';

// Фаза 9.2 README — музыкальные сказки. Один экран с двумя «фазами»:
// select → reading. На странице с sing — кнопка «Спой», pitch-захват с
// удержанием 500мс per note (как в world-trip).

const HIT_TOL = 1.3;
const HOLD_MS = 500;

type ScreenMode = 'select' | 'tale';
type PagePhase = 'idle' | 'listen' | 'sing';

export default function FairytalesScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const [taleId, setTaleId] = useState<string | null>(null);

  const tale = taleId ? getTale(taleId) : null;

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  if (!tale) return <Selector profile={profile} onPick={setTaleId} />;

  return (
    <Reader
      tale={tale}
      onExit={() => {
        voice.stop();
        setTaleId(null);
      }}
      onDone={() => {
        const done = [...new Set([...profile.tellTalesDone, tale.id])];
        const newStickers: string[] = [];
        if (!profile.stickers.includes('tale-first')) newStickers.push('tale-first');
        if (done.length >= FAIRYTALES.length && !profile.stickers.includes('tale-all')) {
          newStickers.push('tale-all');
        }
        update({
          tellTalesDone: done,
          stickers: newStickers.length
            ? [...new Set([...profile.stickers, ...newStickers])]
            : profile.stickers,
          coins: profile.coins + 5,
        });
        setTaleId(null);
      }}
    />
  );
}

function Selector({
  profile,
  onPick,
}: {
  profile: ReturnType<typeof useUserProfile>['profile'];
  onPick: (id: string) => void;
}) {
  const voice = useMascotVoice();
  const greetedRef = useRef(false);

  useEffect(() => {
    if (!voice.supported || greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () => voice.speak('Выбери сказку — будем рассказывать вместе!', { rate: 0.95 }),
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
        <Text style={styles.headerTitle}>Сказки</Text>
        <View style={styles.progressPill}>
          <Text style={styles.progressText}>
            {profile.tellTalesDone.length} / {FAIRYTALES.length}
          </Text>
        </View>
      </View>

      <View style={styles.heroRow}>
        <Mascot isSpeaking={voice.isSpeaking} emotion="happy" size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>📖 Сказки с пением</Text>
          <Text style={styles.heroSub}>В нужный момент маскот попросит спеть!</Text>
        </View>
      </View>

      <View style={styles.talesList}>
        {FAIRYTALES.map(t => {
          const done = profile.tellTalesDone.includes(t.id);
          return (
            <TouchableOpacity
              key={t.id}
              style={[styles.taleCard, done && styles.taleCardDone]}
              onPress={() => onPick(t.id)}
              activeOpacity={0.85}
            >
              <Text style={styles.taleEmoji}>{t.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.taleTitle}>
                  {t.flag} {t.title}
                </Text>
                <Text style={styles.taleDesc}>{t.description}</Text>
              </View>
              {done && <Text style={styles.taleDoneCheck}>✓</Text>}
            </TouchableOpacity>
          );
        })}
      </View>
    </ScrollView>
  );
}

function Reader({
  tale,
  onExit,
  onDone,
}: {
  tale: FairyTale;
  onExit: () => void;
  onDone: () => void;
}) {
  const { profile } = useUserProfile();
  const voice = useMascotVoice();
  const player = useVoicePlayer('flute');
  const [pageIdx, setPageIdx] = useState(0);
  const [phase, setPhase] = useState<PagePhase>('idle');
  const [singIdx, setSingIdx] = useState(0);
  const [singDone, setSingDone] = useState<boolean[]>([]);
  const phaseRef = useRef<PagePhase>('idle');
  phaseRef.current = phase;
  const singIdxRef = useRef(0);
  singIdxRef.current = singIdx;
  const holdStartRef = useRef<number | null>(null);
  const spokeForPageRef = useRef<number | null>(null);

  useEffect(() => {
    player.preload();
  }, []);

  const page = tale.pages[pageIdx];

  // Транспонируем sing-фразу под голос ребёнка (октавами).
  const tunedSing = useMemo(
    () =>
      page.sing
        ? transposeToRange(page.sing.map(n => ({ ...n })), profile.vocalRange)
        : [],
    [page.sing, profile.vocalRange],
  );

  // Маскот читает страницу при заходе на неё, потом — если на странице есть
  // ноты для пения — даёт подсказку «А теперь спой за мной!».
  // ВАЖНО: deps только [pageIdx]. `voice` нестабилен — если положить,
  // useEffect перезапускается на каждый рендер, setTimeout cleanup отменяет
  // speak до того, как он сработает, и маскот молчит.
  useEffect(() => {
    if (spokeForPageRef.current === pageIdx) return;
    spokeForPageRef.current = pageIdx;
    setPhase('idle');
    setSingIdx(0);
    setSingDone(new Array(page.sing?.length ?? 0).fill(false));
    holdStartRef.current = null;
    const t = setTimeout(() => {
      voice.speak(page.text, {
        rate: 0.95,
        onEnd: () => {
          // Если на странице есть фраза для пения — после чтения говорим как.
          if (page.sing && page.sing.length > 0) {
            setTimeout(
              () =>
                voice.speak(
                  'А теперь спой за мной! Нажми «Послушать», запомни мелодию и повтори.',
                  { rate: 0.95, pitch: 1.15 },
                ),
              250,
            );
          }
        },
      });
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageIdx]);

  const handlePitch = useCallback(
    (p: PitchData | null) => {
      if (phaseRef.current !== 'sing') return;
      const note = tunedSing[singIdxRef.current];
      if (!note) return;
      const onTarget = p !== null && Math.abs(pitchDelta(p.midi, note.midi)) <= HIT_TOL;
      if (onTarget) {
        if (holdStartRef.current === null) holdStartRef.current = Date.now();
        const held = Date.now() - holdStartRef.current;
        if (held >= HOLD_MS) {
          holdStartRef.current = null;
          const idx = singIdxRef.current;
          setSingDone(prev => {
            const next = [...prev];
            next[idx] = true;
            return next;
          });
          if (idx + 1 >= tunedSing.length) {
            finishSing();
          } else {
            setSingIdx(idx + 1);
          }
        }
      } else {
        holdStartRef.current = null;
      }
    },
    [tunedSing],
  );

  const { isListening, pitch, start, stop } = useAudioPitch(handlePitch);

  const playSing = useCallback(async () => {
    setPhase('listen');
    for (let i = 0; i < tunedSing.length; i++) {
      setSingIdx(i);
      player.play(tunedSing[i].midi, 0.7);
      await new Promise(r => setTimeout(r, 750));
    }
    setSingIdx(0);
    setPhase('idle');
  }, [player, tunedSing]);

  const beginSing = useCallback(async () => {
    voice.stop();
    setPhase('sing');
    phaseRef.current = 'sing';
    setSingIdx(0);
    setSingDone(new Array(tunedSing.length).fill(false));
    holdStartRef.current = null;
    if (!isListening) await start();
  }, [isListening, start, tunedSing.length, voice]);

  const finishSing = useCallback(() => {
    stop();
    setPhase('idle');
    phaseRef.current = 'idle';
    // Без setTimeout — iPhone Safari теряет user-gesture при задержке.
    voice.speak('Здорово!', { rate: 1, pitch: 1.3 });
  }, [stop, voice]);

  const nextPage = () => {
    voice.stop();
    stop();
    if (pageIdx + 1 >= tale.pages.length) {
      onDone();
      return;
    }
    setPageIdx(pageIdx + 1);
  };

  const allSingDone = page.sing ? singDone.length > 0 && singDone.every(Boolean) : true;
  const currentSingNote = tunedSing[singIdx];

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onExit} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {tale.flag} {tale.title}
        </Text>
        <Text style={styles.pageCount}>
          {pageIdx + 1} / {tale.pages.length}
        </Text>
      </View>

      <View style={styles.pageCard}>
        <Text style={styles.pageEmoji}>{page.emoji}</Text>
        <Text style={styles.pageText}>{page.text}</Text>
      </View>

      {page.sing && (
        <View style={styles.singCard}>
          {page.singHint && <Text style={styles.singHint}>{page.singHint}</Text>}
          <View style={styles.lyricsRow}>
            {tunedSing.map((n, i) => (
              <View
                key={i}
                style={[
                  styles.lyricChip,
                  i === singIdx && phase === 'sing' && styles.lyricChipCurrent,
                  singDone[i] && styles.lyricChipDone,
                ]}
              >
                <Text style={styles.lyricText}>{n.lyric}</Text>
              </View>
            ))}
          </View>

          {phase === 'sing' && currentSingNote && (
            <View style={styles.ballWrap}>
              <PitchBall
                targetMidi={currentSingNote.midi}
                currentMidi={pitch?.midi ?? null}
                matchLevel={
                  pitch && Math.abs(pitchDelta(pitch.midi, currentSingNote.midi)) <= HIT_TOL
                    ? 'hit'
                    : pitch
                      ? 'close'
                      : 'idle'
                }
                isListening={isListening}
                targetLabel={currentSingNote.lyric}
                targetEmoji="🎯"
                height={200}
                rangeMin={Math.min(...tunedSing.map(n => n.midi)) - 5}
                rangeMax={Math.max(...tunedSing.map(n => n.midi)) + 5}
                hitTolerance={HIT_TOL}
                closeTolerance={HIT_TOL + 1.2}
              />
            </View>
          )}

          {phase !== 'sing' && (
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.btn, styles.btnSecondary]}
                onPress={playSing}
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
        </View>
      )}

      <TouchableOpacity
        style={[styles.nextBtn, !allSingDone && page.sing && styles.nextBtnDim]}
        onPress={nextPage}
        disabled={!allSingDone && !!page.sing}
      >
        <Text style={styles.nextBtnText}>
          {pageIdx + 1 >= tale.pages.length ? '🏠 Финал' : 'Дальше →'}
        </Text>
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
  pageCount: {
    color: '#AAA',
    fontSize: 12,
    fontWeight: '700',
    width: 50,
    textAlign: 'right',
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
  heroRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#16213E', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#2A2A4A',
  },
  heroTitle: { color: '#FFD700', fontSize: 17, fontWeight: '800' },
  heroSub: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 2 },
  talesList: { gap: 10 },
  taleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#2A2A4A',
  },
  taleCardDone: { borderColor: '#2ECC71', backgroundColor: '#1F3A2A' },
  taleEmoji: { fontSize: 44 },
  taleTitle: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  taleDesc: { color: '#AAA', fontSize: 12, marginTop: 2 },
  taleDoneCheck: { color: '#2ECC71', fontSize: 22, fontWeight: '800' },
  pageCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  pageEmoji: { fontSize: 70 },
  pageText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
  },
  singCard: {
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FFD70066',
    gap: 10,
  },
  singHint: { color: '#FFD700', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  lyricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
  },
  lyricChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#0F1A2E',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  lyricChipCurrent: { backgroundColor: '#3A2F0A', borderColor: '#FFD700' },
  lyricChipDone: { backgroundColor: '#1F3A2A', borderColor: '#2ECC71' },
  lyricText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  ballWrap: { alignItems: 'center' },
  actionsRow: {
    flexDirection: 'row', gap: 10, justifyContent: 'center', flexWrap: 'wrap',
  },
  btn: {
    backgroundColor: '#E94560', borderRadius: 50,
    paddingHorizontal: 22, paddingVertical: 12,
    minWidth: 140, alignItems: 'center',
  },
  btnSecondary: {
    backgroundColor: '#0F1A2E', borderWidth: 1, borderColor: '#2A2A4A',
  },
  btnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  nextBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingVertical: 14,
    alignItems: 'center',
    marginHorizontal: 24,
  },
  nextBtnDim: { backgroundColor: '#3A2A3A' },
  nextBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
