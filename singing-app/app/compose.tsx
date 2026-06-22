import { useCallback, useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useVoicePlayer, type VoiceInstrument } from '@/hooks/useVoicePlayer';
import { useMelodies, type Melody, type MelodyNote } from '@/hooks/useMelodies';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { Mascot } from '@/components/Mascot';
import { PointingHand } from '@/components/PointingHand';

type Phase = 'idle' | 'recording' | 'recorded' | 'playing';

interface InstrumentDef {
  id: VoiceInstrument;
  emoji: string;
  name: string;
}

const INSTRUMENTS: InstrumentDef[] = [
  { id: 'acoustic_grand_piano', emoji: '🎹', name: 'Пианино' },
  { id: 'flute', emoji: '🪈', name: 'Флейта' },
  { id: 'acoustic_guitar_nylon', emoji: '🎸', name: 'Гитара' },
  { id: 'violin', emoji: '🎻', name: 'Скрипка' },
];

// Сглаживание потока pitch → дискретные ноты:
// нота записывается, только если ребёнок продержал её ≥150мс. Меньше — шум.
const MIN_NOTE_MS = 150;

export default function ComposeScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const sfx = useSoundEffects();
  const melodies = useMelodies();

  const piano = useVoicePlayer('acoustic_grand_piano');
  const flute = useVoicePlayer('flute');
  const guitar = useVoicePlayer('acoustic_guitar_nylon');
  const violin = useVoicePlayer('violin');
  const playerByInstrument: Record<VoiceInstrument, ReturnType<typeof useVoicePlayer>> = {
    acoustic_grand_piano: piano,
    flute,
    acoustic_guitar_nylon: guitar,
    violin,
    choir_aahs: piano,
    voice_oohs: piano,
  };

  const [phase, setPhase] = useState<Phase>('idle');
  const [instrument, setInstrument] = useState<VoiceInstrument>('acoustic_grand_piano');
  const [draftNotes, setDraftNotes] = useState<MelodyNote[]>([]);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [recordingSec, setRecordingSec] = useState(0);

  // Аккумулятор для группировки pitch-фреймов в ноты.
  const noteAccumRef = useRef<{ midi: number; startMs: number } | null>(null);
  const notesAccumRef = useRef<MelodyNote[]>([]);
  const recordStartRef = useRef<number>(0);
  // Флаг, чтобы handlePitch не лез в работу когда мы не в режиме записи.
  const isRecordingRef = useRef(false);
  // Отмена воспроизведения мелодии (промисы внутри playMelody).
  const playCancelledRef = useRef<{ cancelled: boolean }>({ cancelled: false });

  const handlePitch = useCallback((p: PitchData | null) => {
    if (!isRecordingRef.current) return;
    const now = performance.now();
    const m = p?.midi ?? null;
    const cur = noteAccumRef.current;

    if (cur && (m === null || m !== cur.midi)) {
      // Финализируем текущую ноту, если достаточно долго удерживалась.
      const dur = now - cur.startMs;
      if (dur >= MIN_NOTE_MS) {
        notesAccumRef.current.push({
          midi: cur.midi,
          startMs: cur.startMs - recordStartRef.current,
          durationMs: dur,
        });
      }
      noteAccumRef.current = m !== null ? { midi: m, startMs: now } : null;
    } else if (!cur && m !== null) {
      noteAccumRef.current = { midi: m, startMs: now };
    }
  }, []);

  const pitch = useAudioPitch(handlePitch);

  const greetedRef = useRef(false);
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = setTimeout(
      () =>
        voice.speak(
          'Спой свою мелодию — а я подыграю на пианино! Нажми «Запись» и пой.',
          { rate: 0.95 },
        ),
      400,
    );
    piano.preload();
    return () => {
      clearTimeout(t);
      voice.stop();
      pitch.stop();
      playCancelledRef.current.cancelled = true;
    };
  }, []);

  // Таймер записи.
  useEffect(() => {
    if (phase !== 'recording') {
      setRecordingSec(0);
      return;
    }
    const started = performance.now();
    const id = setInterval(() => {
      setRecordingSec((performance.now() - started) / 1000);
    }, 200);
    return () => clearInterval(id);
  }, [phase]);

  const startRecord = useCallback(async () => {
    voice.stop();
    setDraftNotes([]);
    notesAccumRef.current = [];
    noteAccumRef.current = null;
    recordStartRef.current = performance.now();
    isRecordingRef.current = true;
    setPhase('recording');
    if (!pitch.isListening) await pitch.start();
  }, [pitch, voice]);

  const stopRecord = useCallback(() => {
    // Финализируем последнюю ноту в буфере.
    const cur = noteAccumRef.current;
    if (cur) {
      const dur = performance.now() - cur.startMs;
      if (dur >= MIN_NOTE_MS) {
        notesAccumRef.current.push({
          midi: cur.midi,
          startMs: cur.startMs - recordStartRef.current,
          durationMs: dur,
        });
      }
    }
    isRecordingRef.current = false;
    noteAccumRef.current = null;
    pitch.stop();
    const notes = notesAccumRef.current.slice();
    setDraftNotes(notes);
    setPhase(notes.length > 0 ? 'recorded' : 'idle');
    if (notes.length === 0) {
      voice.speak('Не получилось услышать. Попробуй петь чуть громче!', { rate: 0.95 });
    }
  }, [pitch, voice]);

  const playMelody = useCallback(
    async (notes: MelodyNote[], inst: VoiceInstrument) => {
      if (notes.length === 0) return;
      const player = playerByInstrument[inst] ?? piano;
      await player.preload();
      // Каждое воспроизведение получает свой токен отмены.
      const token = { cancelled: false };
      playCancelledRef.current.cancelled = true; // отменить предыдущее
      playCancelledRef.current = token;
      const startedAt = performance.now();
      for (const note of notes) {
        const elapsed = performance.now() - startedAt;
        const wait = note.startMs - elapsed;
        if (wait > 0) await new Promise(r => setTimeout(r, wait));
        if (token.cancelled) return;
        player.play(note.midi, Math.max(0.25, note.durationMs / 1000));
      }
      // Подождать пока последняя нота отзвучит.
      const last = notes[notes.length - 1];
      const totalMs = last.startMs + last.durationMs;
      const remain = totalMs - (performance.now() - startedAt);
      if (remain > 0) await new Promise(r => setTimeout(r, remain));
    },
    [playerByInstrument, piano],
  );

  const playDraft = useCallback(async () => {
    setPhase('playing');
    await playMelody(draftNotes, instrument);
    setPhase(prev => (prev === 'playing' ? 'recorded' : prev));
  }, [draftNotes, instrument, playMelody]);

  const cancelPlay = useCallback(() => {
    playCancelledRef.current.cancelled = true;
    setPhase('recorded');
    setPlayingId(null);
  }, []);

  const playSaved = useCallback(
    async (entry: Melody) => {
      setPlayingId(entry.id);
      await playMelody(entry.notes, entry.instrument);
      setPlayingId(prev => (prev === entry.id ? null : prev));
    },
    [playMelody],
  );

  const saveDraft = useCallback(() => {
    if (draftNotes.length === 0) return;
    melodies.add(draftNotes, instrument);
    sfx.cheer();
    voice.speak('Сохранила! Твоя мелодия — в библиотеке.', { rate: 0.95 });
    setDraftNotes([]);
    setPhase('idle');
    if (!profile.stickers.includes('composer-first')) {
      update({
        stickers: [...profile.stickers, 'composer-first'],
        totalStars: profile.totalStars + 5,
      });
    }
  }, [draftNotes, instrument, melodies, profile.stickers, profile.totalStars, sfx, update, voice]);

  const discardDraft = useCallback(() => {
    playCancelledRef.current.cancelled = true;
    setDraftNotes([]);
    setPhase('idle');
  }, []);

  const handleRemove = useCallback(
    (entry: Melody) => {
      if (typeof window !== 'undefined') {
        const ok = window.confirm?.(`Удалить «${entry.name}»?`);
        if (!ok) return;
      }
      if (playingId === entry.id) cancelPlay();
      melodies.remove(entry.id);
    },
    [cancelPlay, melodies, playingId],
  );

  const exit = useCallback(() => {
    playCancelledRef.current.cancelled = true;
    isRecordingRef.current = false;
    voice.stop();
    pitch.stop();
    router.back();
  }, [pitch, voice]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={exit} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Сочини мелодию</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.hero}>
        <Mascot
          isSpeaking={voice.isSpeaking}
          emotion={phase === 'recording' ? 'singing' : phase === 'playing' ? 'cheering' : 'idle'}
          size={56}
        />
        <Text style={styles.heroText}>
          Спой что захочешь — я запомню ноты и подыграю на любом инструменте!
        </Text>
      </View>

      <View style={styles.instrumentRow}>
        {INSTRUMENTS.map(i => (
          <TouchableOpacity
            key={i.id}
            style={[styles.instChip, instrument === i.id && styles.instChipActive]}
            onPress={() => setInstrument(i.id)}
          >
            <Text style={styles.instEmoji}>{i.emoji}</Text>
            <Text style={[styles.instName, instrument === i.id && styles.instNameActive]}>
              {i.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.recordPanel}>
        {phase === 'idle' && (
          <View style={styles.recordBtnWrap}>
            <PointingHand direction="right" size={28} />
            <TouchableOpacity style={[styles.bigBtn, styles.bigBtnRecord]} onPress={startRecord}>
              <Text style={styles.bigBtnText}>● Запись</Text>
            </TouchableOpacity>
          </View>
        )}
        {phase === 'recording' && (
          <View style={styles.recordingState}>
            <Text style={styles.recordingTimer}>● {recordingSec.toFixed(1)} сек</Text>
            <Text style={styles.smallText}>Нот пока: {notesAccumRef.current.length}</Text>
            <TouchableOpacity style={[styles.bigBtn, styles.bigBtnStop]} onPress={stopRecord}>
              <Text style={styles.bigBtnText}>■ Стоп</Text>
            </TouchableOpacity>
          </View>
        )}
        {pitch.error && <Text style={styles.errorText}>{pitch.error}</Text>}
      </View>

      {phase !== 'idle' && phase !== 'recording' && draftNotes.length > 0 && (
        <View style={styles.draftPanel}>
          <Text style={styles.panelTitle}>Моя мелодия — {draftNotes.length} нот</Text>
          <NotesStrip notes={draftNotes} />
          <View style={styles.draftActions}>
            {phase !== 'playing' ? (
              <TouchableOpacity
                style={[styles.bigBtn, styles.bigBtnPlay]}
                onPress={playDraft}
              >
                <Text style={styles.bigBtnText}>▶ Играть</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.bigBtn, styles.bigBtnStop]}
                onPress={cancelPlay}
              >
                <Text style={styles.bigBtnText}>■ Стоп</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[styles.bigBtn, styles.bigBtnSave]} onPress={saveDraft}>
              <Text style={styles.bigBtnText}>💾 Сохранить</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.bigBtn, styles.bigBtnDiscard]} onPress={discardDraft}>
              <Text style={styles.bigBtnText}>↻ Заново</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Text style={styles.libraryTitle}>Мои мелодии — {melodies.entries.length}</Text>

      {melodies.entries.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyEmoji}>🎼</Text>
          <Text style={styles.emptyHint}>
            Запиши мелодию и нажми «💾 Сохранить» — она появится здесь.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {melodies.entries.map(entry => {
            const isPlayingSaved = playingId === entry.id;
            return (
              <View key={entry.id} style={styles.savedRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.savedTitle}>{entry.name}</Text>
                  <Text style={styles.savedMeta}>
                    {entry.notes.length} нот ·{' '}
                    {INSTRUMENTS.find(i => i.id === entry.instrument)?.name ?? 'Пианино'}
                  </Text>
                </View>
                {!isPlayingSaved ? (
                  <TouchableOpacity
                    style={[styles.iconBtn, styles.iconBtnPlay]}
                    onPress={() => playSaved(entry)}
                  >
                    <Text style={styles.iconBtnText}>▶</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity style={styles.iconBtn} onPress={cancelPlay}>
                    <Text style={styles.iconBtnText}>■</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.iconBtn} onPress={() => handleRemove(entry)}>
                  <Text style={[styles.iconBtnText, { color: '#E94560' }]}>✕</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const NOTE_NAMES_RU = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];

function NotesStrip({ notes }: { notes: MelodyNote[] }) {
  // Простая визуализация нот: имя ноты + относительная длина.
  // Не пытается быть нотным станом — это для маленьких детей.
  return (
    <View style={styles.notesStrip}>
      {notes.map((n, i) => {
        const idx = ((n.midi % 12) + 12) % 12;
        const name = NOTE_NAMES_RU[idx];
        const widthScale = Math.min(2, Math.max(0.5, n.durationMs / 400));
        return (
          <View
            key={i}
            style={[
              styles.noteChip,
              { minWidth: 36 * widthScale, backgroundColor: noteColor(n.midi) },
            ]}
          >
            <Text style={styles.noteChipText}>{name}</Text>
          </View>
        );
      })}
    </View>
  );
}

function noteColor(midi: number): string {
  // Чередование цветов по midi — просто чтобы строчка выглядела красиво.
  const palette = ['#3498DB', '#E94560', '#2ECC71', '#F39C12', '#9B59B6', '#1ABC9C', '#FFD700'];
  return palette[((midi % 12) + 12) % palette.length];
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
  headerTitle: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  heroText: { color: '#DDD', fontSize: 13, flex: 1, lineHeight: 18 },
  instrumentRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  instChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16213E',
    borderRadius: 50,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 2,
    borderColor: '#2A2A4A',
  },
  instChipActive: {
    borderColor: '#FFD700',
    backgroundColor: '#2A2A4A',
  },
  instEmoji: { fontSize: 16 },
  instName: { color: '#AAA', fontSize: 12, fontWeight: '700' },
  instNameActive: { color: '#FFD700' },
  recordPanel: {
    backgroundColor: '#16213E',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 8,
  },
  recordBtnWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  recordingState: { alignItems: 'center', gap: 8 },
  recordingTimer: { color: '#E94560', fontSize: 20, fontWeight: '800' },
  errorText: { color: '#E94560', fontSize: 12, textAlign: 'center' },
  smallText: { color: '#888', fontSize: 12 },
  draftPanel: {
    backgroundColor: '#16213E',
    borderRadius: 16,
    padding: 14,
    borderWidth: 2,
    borderColor: '#FFD700',
    gap: 10,
  },
  panelTitle: {
    color: '#FFD700',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  notesStrip: {
    flexDirection: 'row',
    gap: 4,
    flexWrap: 'wrap',
  },
  noteChip: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteChipText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  draftActions: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  bigBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 50,
    alignItems: 'center',
  },
  bigBtnRecord: { backgroundColor: '#E94560' },
  bigBtnStop: { backgroundColor: '#B0344A' },
  bigBtnPlay: { backgroundColor: '#3498DB' },
  bigBtnSave: { backgroundColor: '#2ECC71' },
  bigBtnDiscard: { backgroundColor: '#2A2A4A' },
  bigBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  libraryTitle: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginTop: 6,
  },
  emptyCard: {
    backgroundColor: '#16213E',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  emptyEmoji: { fontSize: 52 },
  emptyHint: {
    color: '#AAA',
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 18,
  },
  list: { gap: 8 },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#16213E',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  savedTitle: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  savedMeta: { color: '#888', fontSize: 11, marginTop: 2 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnPlay: { backgroundColor: '#3498DB' },
  iconBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
});
