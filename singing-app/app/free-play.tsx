import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAudioPitch, type PitchData } from '@/hooks/useAudioPitch';
import { useKaraoke } from '@/hooks/useKaraoke';
import { useRecorder, type Recording } from '@/hooks/useRecorder';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { useSelectedSong } from '@/hooks/useSelectedSong';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useTimeCapsule } from '@/hooks/useTimeCapsule';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useVoicePlayer } from '@/hooks/useVoicePlayer';
import { Mascot, type MascotEmotion } from '@/components/Mascot';
import { PitchBall } from '@/components/PitchBall';
import { midiToName, type SongNote, type Song } from '@/constants/songs';
import { classifyPitch } from '@/utils/pitchMatch';
import { adaptNotes } from '@/utils/songAdaptation';

const STATUS_COLOR = {
  low: '#4A90D9',
  perfect: '#2ECC71',
  high: '#E74C3C',
};

const STATUS_TEXT = {
  low: '↓ Слишком низко',
  perfect: '✓ В тон!',
  high: '↑ Слишком высоко',
};

type Mode = 'karaoke' | 'tuner';

export default function FreePlayScreen() {
  const [mode, setMode] = useState<Mode>('karaoke');
  const { song: baseSong } = useSelectedSong();
  const { profile } = useUserProfile();
  // Фаза 2.3: применяем адаптацию ко всем нотам песни (кроме партии маскота
  // в дуэтах — её ребёнок не поёт). Песня внешне остаётся той же — UI
  // отрисовывается уже с адаптированными midi.
  const { song, adaptation } = useMemo(() => {
    const childNotes = baseSong.notes.filter(n => !n.byMascot);
    const adapted = adaptNotes(childNotes, profile.stats.hitsByMidi, profile.vocalRange);
    // Склеиваем обратно: подменяем midi у детских нот, партию маскота не трогаем.
    let i = 0;
    const merged = baseSong.notes.map(n =>
      n.byMascot ? n : { ...n, midi: adapted.notes[i++].midi },
    );
    const result: Song = { ...baseSong, notes: merged };
    return { song: result, adaptation: adapted };
  }, [baseSong, profile.stats.hitsByMidi, profile.vocalRange]);

  const karaoke = useKaraoke(song);
  const voice = useMascotVoice();
  const greetedRef = useRef(false);

  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const adaptedSuffix =
      adaptation.swaps.length > 0
        ? ' Сегодня споём чуть-чуть по-другому — будет удобнее!'
        : '';
    const t = setTimeout(
      () =>
        voice.speak(
          `Это «${song.title}». Включи микрофон и попой со мной! Можно подсмотреть, какая нота должна звучать.${adaptedSuffix}`,
        ),
      600,
    );
    return () => {
      clearTimeout(t);
      voice.stop();
    };
  }, []);

  const handlePitch = useCallback(
    (p: PitchData | null) => {
      if (mode === 'karaoke' && karaoke.state.isPlaying) {
        karaoke.registerPitch(p?.midi ?? null);
      }
    },
    [mode, karaoke],
  );

  const { isListening, pitch, error, stream, start, stop } = useAudioPitch(handlePitch);
  const capsule = useTimeCapsule();
  // Капсула получает копию каждой записи. Хук сам решит, сохранять или нет
  // (одна запись в календарный месяц — больше игнорируется).
  const recorder = useRecorder(stream, {
    onRecorded: (rec, blob) => {
      capsule.addIfFirstThisMonth(blob, rec.durationMs, song.title);
    },
  });
  const speech = useSpeechRecognition('ru-RU');

  useEffect(() => {
    if (!isListening && recorder.isRecording) recorder.stop();
  }, [isListening, recorder]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Свободная игра</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.modeTabs}>
        <TouchableOpacity
          style={[styles.modeTab, mode === 'karaoke' && styles.modeTabActive]}
          onPress={() => setMode('karaoke')}
        >
          <Text style={[styles.modeTabText, mode === 'karaoke' && styles.modeTabTextActive]}>
            🎤 Караоке
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeTab, mode === 'tuner' && styles.modeTabActive]}
          onPress={() => setMode('tuner')}
        >
          <Text style={[styles.modeTabText, mode === 'tuner' && styles.modeTabTextActive]}>
            🎯 Тюнер
          </Text>
        </TouchableOpacity>
      </View>

      {mode === 'tuner' ? (
        <TunerView pitch={pitch} />
      ) : (
        <KaraokeView karaoke={karaoke} pitch={pitch} />
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}

      <View style={styles.controls}>
        <TouchableOpacity
          style={[styles.button, isListening && styles.buttonGhost]}
          onPress={isListening ? stop : start}
        >
          <Text style={styles.buttonText}>
            {isListening ? '🎙 Микрофон вкл' : '🎙 Включить микрофон'}
          </Text>
        </TouchableOpacity>

        {mode === 'karaoke' && (
          <TouchableOpacity
            style={[styles.button, styles.buttonPrimary, !isListening && styles.buttonDisabled]}
            disabled={!isListening}
            onPress={karaoke.state.isPlaying ? karaoke.pause : karaoke.play}
          >
            <Text style={styles.buttonText}>
              {karaoke.state.isPlaying ? '⏸ Пауза' : '▶ Старт песни'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <RecorderPanel recorder={recorder} micOn={isListening} />
      <SpeechPanel speech={speech} />
    </ScrollView>
  );
}

function TunerView({ pitch }: { pitch: PitchData | null }) {
  const color = pitch?.status ? STATUS_COLOR[pitch.status] : '#444';
  const statusText = pitch?.status ? STATUS_TEXT[pitch.status] : '';
  const indicatorPosition = pitch
    ? Math.min(Math.max(((pitch.cents + 50) / 100) * 100, 0), 100)
    : 50;

  return (
    <View style={styles.section}>
      <View style={[styles.noteCircle, { borderColor: color }]}>
        <Text style={[styles.noteText, { color }]}>{pitch ? pitch.note : '—'}</Text>
        {pitch && <Text style={styles.octaveText}>Октава {pitch.octave}</Text>}
      </View>
      {pitch && <Text style={styles.freqText}>{pitch.frequency} Hz</Text>}
      <Text style={[styles.statusText, { color }]}>{statusText}</Text>
      <View style={styles.centsBar}>
        <Text style={styles.centsLabel}>−50</Text>
        <View style={styles.centsTrack}>
          <View style={styles.centerLine} />
          <View
            style={[
              styles.centsIndicator,
              { left: `${indicatorPosition}%` as any, backgroundColor: color },
            ]}
          />
        </View>
        <Text style={styles.centsLabel}>+50</Text>
      </View>
      {pitch && (
        <Text style={styles.centsValue}>
          {pitch.cents > 0 ? '+' : ''}
          {pitch.cents} центов
        </Text>
      )}
    </View>
  );
}

interface KaraokeViewProps {
  karaoke: ReturnType<typeof useKaraoke>;
  pitch: PitchData | null;
}

function KaraokeView({ karaoke, pitch }: KaraokeViewProps) {
  const { song } = useSelectedSong();
  const { state } = karaoke;
  const target = state.current;
  // На партии маскота ребёнка не оцениваем — стрелка matchLevel простаивает.
  const matchLevel =
    target && !target.byMascot ? classifyPitch(pitch?.midi ?? null, target.midi) : 'idle';
  const player = useVoicePlayer('acoustic_grand_piano');

  // Прелоадим пианино только когда песня — дуэт. Иначе нет смысла тащить
  // soundfont для соло-режима.
  useEffect(() => {
    if (song.isDuet) player.preload();
  }, [song.isDuet, player]);

  // Партия маскота: на каждом переходе в новую ноту с byMascot=true играем её
  // через soundfont. Длительность — мин 0.3 сек, чтобы короткие слоги не глушились.
  useEffect(() => {
    if (!state.isPlaying || !target || !target.byMascot) return;
    player.play(target.midi, Math.max(0.3, target.duration / 1000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.currentIndex, state.isPlaying]);

  // На колыбельной маскот «засыпает» через 3 сек после старта песни.
  const isAsleep = !!song.isLullaby && state.isPlaying && state.elapsedMs > 3000;
  const mascotEmotion: MascotEmotion = isAsleep
    ? 'sleeping'
    : state.isPlaying
      ? 'singing'
      : state.finished && state.score >= 50
        ? 'cheering'
        : 'idle';

  const isMascotTurn = !!target?.byMascot;
  const childNoteCount = song.notes.filter(n => !n.byMascot).length;
  const childHitCount = song.notes.filter((n, i) => !n.byMascot && state.hits[i]).length;

  return (
    <View style={styles.section}>
      <TouchableOpacity
        style={styles.songBar}
        onPress={() => router.navigate('/(tabs)/explore')}
        activeOpacity={0.7}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.songBarLabel}>Песня</Text>
          <Text style={styles.songBarTitle}>{song.title}</Text>
        </View>
        <Text style={styles.songBarChevron}>›</Text>
      </TouchableOpacity>

      <View style={styles.duetHeader}>
        <Mascot size={48} emotion={mascotEmotion} isSpeaking={false} />
        {song.isDuet && state.isPlaying && (
          <View
            style={[
              styles.turnChip,
              isMascotTurn ? styles.turnChipMascot : styles.turnChipChild,
            ]}
          >
            <Text style={styles.turnChipText}>
              {isMascotTurn ? '🦊 Маскот поёт' : '🧒 Твоя очередь!'}
            </Text>
          </View>
        )}
        {song.isLullaby && state.isPlaying && (
          <View style={[styles.turnChip, styles.turnChipLullaby]}>
            <Text style={styles.turnChipText}>{isAsleep ? '💤 Спит' : '🌙 Пой тише…'}</Text>
          </View>
        )}
      </View>

      <PitchBall
        targetMidi={target?.midi ?? 60}
        currentMidi={pitch?.midi ?? null}
        matchLevel={matchLevel}
        isListening={!!pitch || matchLevel !== 'idle'}
        targetLabel={target ? target.lyric : ''}
        targetEmoji={isMascotTurn ? '🦊' : '🎵'}
        height={260}
      />

      <LyricsTrack notes={song.notes} hits={state.hits} currentIndex={state.currentIndex} />

      <View style={styles.scoreRow}>
        <Text style={styles.scoreLabel}>Очки</Text>
        <Text style={styles.scoreValue}>
          {childHitCount} / {childNoteCount}
        </Text>
        <Text style={styles.scorePercent}>{state.score}%</Text>
      </View>

      {state.finished && (
        <Text style={styles.finishedText}>
          {state.score >= 80 ? '🌟 Отлично!' : state.score >= 50 ? '👍 Неплохо!' : '🎵 Попробуй ещё раз'}
        </Text>
      )}
    </View>
  );
}

function LyricsTrack({
  notes,
  hits,
  currentIndex,
}: {
  notes: SongNote[];
  hits: boolean[];
  currentIndex: number;
}) {
  return (
    <View style={styles.lyricsTrack}>
      {notes.map((n, i) => {
        const isCurrent = i === currentIndex;
        const isHit = hits[i];
        const isPast = currentIndex >= 0 && i < currentIndex;
        return (
          <View
            key={i}
            style={[
              styles.lyricChip,
              isCurrent && styles.lyricChipCurrent,
              isHit && styles.lyricChipHit,
              isPast && !isHit && styles.lyricChipMiss,
            ]}
          >
            <Text style={[styles.lyricText, isCurrent && styles.lyricTextCurrent]}>
              {n.lyric}
            </Text>
            <Text style={styles.lyricSubText}>{midiToName(n.midi).note}</Text>
          </View>
        );
      })}
    </View>
  );
}

function RecorderPanel({
  recorder,
  micOn,
}: {
  recorder: ReturnType<typeof useRecorder>;
  micOn: boolean;
}) {
  return (
    <View style={styles.recorderPanel}>
      <View style={styles.panelHeader}>
        <Text style={styles.panelTitle}>Запись (MP3)</Text>
        {recorder.recordings.length > 0 && (
          <TouchableOpacity onPress={recorder.clearAll}>
            <Text style={styles.clearAllText}>Очистить все</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.recorderRow}>
        {!recorder.isRecording ? (
          <TouchableOpacity
            style={[styles.recButton, !micOn && styles.buttonDisabled]}
            disabled={!micOn}
            onPress={recorder.start}
          >
            <Text style={styles.recDot}>●</Text>
            <Text style={styles.recButtonText}>Запись</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.recButton, styles.recButtonActive]}
            onPress={recorder.stop}
          >
            <Text style={styles.recDotActive}>■</Text>
            <Text style={styles.recButtonText}>Стоп</Text>
          </TouchableOpacity>
        )}
      </View>

      {recorder.isRecording && <Text style={styles.recHint}>● Идёт запись...</Text>}
      {recorder.error && <Text style={styles.errorText}>{recorder.error}</Text>}
      {!micOn && !recorder.isRecording && (
        <Text style={styles.recHintMuted}>Сначала включи микрофон</Text>
      )}

      {recorder.recordings.length > 0 && (
        <View style={styles.recordingsList}>
          {recorder.recordings.map((r, i) => (
            <RecordingItem
              key={r.id}
              recording={r}
              index={recorder.recordings.length - i}
              isPlaying={recorder.playingId === r.id}
              onPlay={() => recorder.play(r.id)}
              onPause={recorder.pause}
              onDownload={() => recorder.download(r.id)}
              onRemove={() => recorder.remove(r.id)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function RecordingItem({
  recording,
  index,
  isPlaying,
  onPlay,
  onPause,
  onDownload,
  onRemove,
}: {
  recording: Recording;
  index: number;
  isPlaying: boolean;
  onPlay: () => void;
  onPause: () => void;
  onDownload: () => void;
  onRemove: () => void;
}) {
  const seconds = Math.round(recording.durationMs / 1000);
  const time = new Date(recording.createdAt).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return (
    <View style={styles.recordingRow}>
      <View style={styles.recordingInfo}>
        <Text style={styles.recordingName}>Запись #{index}</Text>
        <Text style={styles.recordingMeta}>
          {time} · {seconds} сек
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.iconBtn, isPlaying && styles.iconBtnActive]}
        onPress={isPlaying ? onPause : onPlay}
      >
        <Text style={styles.iconBtnText}>{isPlaying ? '⏸' : '▶'}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.iconBtn} onPress={onDownload}>
        <Text style={styles.iconBtnText}>⬇</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.iconBtn} onPress={onRemove}>
        <Text style={[styles.iconBtnText, { color: '#E74C3C' }]}>✕</Text>
      </TouchableOpacity>
    </View>
  );
}

function SpeechPanel({ speech }: { speech: ReturnType<typeof useSpeechRecognition> }) {
  if (!speech.supported) {
    return (
      <View style={styles.recorderPanel}>
        <Text style={styles.panelTitle}>Распознавание речи</Text>
        <Text style={styles.recHintMuted}>
          Не поддерживается этим браузером. Открой в Chrome или Edge.
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.recorderPanel}>
      <View style={styles.panelHeader}>
        <Text style={styles.panelTitle}>Распознавание речи (эксперимент)</Text>
        {(speech.transcript || speech.interim) && !speech.isListening && (
          <TouchableOpacity onPress={speech.reset}>
            <Text style={styles.clearAllText}>Очистить</Text>
          </TouchableOpacity>
        )}
      </View>
      <Text style={styles.recHintMuted}>
        Web Speech API распознаёт речь, не пение. С песнями результат непредсказуем.
      </Text>
      <View style={styles.recorderRow}>
        <TouchableOpacity
          style={[styles.recButton, speech.isListening && styles.recButtonActive]}
          onPress={speech.isListening ? speech.stop : speech.start}
        >
          <Text style={styles.recButtonText}>
            {speech.isListening ? '🗣 Стоп' : '🗣 Слушать речь'}
          </Text>
        </TouchableOpacity>
      </View>
      {(speech.transcript || speech.interim) && (
        <View style={styles.transcriptBox}>
          <Text style={styles.transcriptText}>
            {speech.transcript}
            {speech.interim ? (
              <Text style={styles.transcriptInterim}>
                {speech.transcript ? ' ' : ''}
                {speech.interim}
              </Text>
            ) : null}
          </Text>
        </View>
      )}
      {speech.error && <Text style={styles.errorText}>{speech.error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#1A1A2E',
    alignItems: 'center',
    gap: 16,
    padding: 24,
    paddingTop: 60,
    paddingBottom: 40,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 380,
  },
  backBtn: { padding: 8 },
  backText: { color: '#AAA', fontSize: 22 },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FF6B3D22',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: '#FF6B3D55',
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FF6B3D',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  streakEmoji: {
    fontSize: 14,
  },
  streakNumber: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  streakLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  gameBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16213E',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: '#9B59B655',
    gap: 12,
  },
  stickerPanel: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  stickerPanelTitle: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  stickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  stickerItem: {
    width: 64,
    backgroundColor: '#1A2440',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 2,
  },
  stickerItemLocked: {
    opacity: 0.6,
  },
  stickerEmoji: {
    fontSize: 22,
  },
  stickerName: {
    color: '#AAA',
    fontSize: 9,
    fontWeight: '600',
    textAlign: 'center',
  },
  lessonBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16213E',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 12,
  },
  lessonBannerIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonBannerTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  lessonBannerSub: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
  },
  lessonBannerChevron: {
    color: '#888',
    fontSize: 24,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: '#16213E',
    borderRadius: 24,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
  },
  modeTabActive: {
    backgroundColor: '#E94560',
  },
  modeTabText: {
    color: '#AAA',
    fontWeight: '600',
  },
  modeTabTextActive: {
    color: '#FFF',
  },
  section: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
  },
  noteCircle: {
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#16213E',
  },
  noteText: {
    fontSize: 72,
    fontWeight: 'bold',
  },
  octaveText: {
    fontSize: 14,
    color: '#AAAAAA',
    marginTop: -8,
  },
  freqText: {
    fontSize: 14,
    color: '#888',
  },
  statusText: {
    fontSize: 22,
    fontWeight: '600',
    minHeight: 30,
  },
  centsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    maxWidth: 320,
  },
  centsLabel: {
    color: '#666',
    fontSize: 12,
    width: 28,
    textAlign: 'center',
  },
  centsTrack: {
    flex: 1,
    height: 8,
    backgroundColor: '#2A2A4A',
    borderRadius: 4,
    position: 'relative',
    justifyContent: 'center',
  },
  centerLine: {
    position: 'absolute',
    left: '50%',
    width: 2,
    height: 16,
    backgroundColor: '#555',
    marginLeft: -1,
    top: -4,
  },
  centsIndicator: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    top: -4,
    marginLeft: -8,
  },
  centsValue: {
    color: '#888',
    fontSize: 13,
  },
  errorText: {
    color: '#E74C3C',
    fontSize: 14,
    textAlign: 'center',
  },
  controls: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 8,
  },
  button: {
    backgroundColor: '#444',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 50,
  },
  buttonGhost: {
    backgroundColor: '#2A2A4A',
  },
  buttonPrimary: {
    backgroundColor: '#E94560',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  songBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16213E',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  duetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  turnChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 50,
    borderWidth: 1,
  },
  turnChipMascot: {
    backgroundColor: '#F39C1233',
    borderColor: '#F39C12',
  },
  turnChipChild: {
    backgroundColor: '#2ECC7133',
    borderColor: '#2ECC71',
  },
  turnChipLullaby: {
    backgroundColor: '#9B59B633',
    borderColor: '#9B59B6',
  },
  turnChipText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  songBarLabel: {
    color: '#888',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  songBarTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  songBarChevron: {
    color: '#888',
    fontSize: 28,
    marginLeft: 8,
  },
  targetCircle: {
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 4,
    backgroundColor: '#16213E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetNote: {
    fontSize: 56,
    fontWeight: 'bold',
  },
  targetOctave: {
    fontSize: 12,
    color: '#888',
    marginTop: -4,
  },
  targetLyric: {
    fontSize: 16,
    color: '#FFF',
    marginTop: 4,
    fontWeight: '600',
  },
  singerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  singerLabel: {
    color: '#888',
    fontSize: 14,
  },
  singerNote: {
    fontSize: 18,
    fontWeight: '700',
  },
  lyricsTrack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
    paddingHorizontal: 8,
    marginTop: 8,
  },
  lyricChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#16213E',
    minWidth: 44,
    alignItems: 'center',
  },
  lyricChipCurrent: {
    backgroundColor: '#E94560',
    transform: [{ scale: 1.1 }],
  },
  lyricChipHit: {
    backgroundColor: '#1F6A3D',
  },
  lyricChipMiss: {
    backgroundColor: '#3A1F1F',
  },
  lyricText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  lyricTextCurrent: {
    fontWeight: 'bold',
  },
  lyricSubText: {
    color: '#999',
    fontSize: 10,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 12,
    marginTop: 4,
  },
  scoreLabel: {
    color: '#888',
    fontSize: 14,
  },
  scoreValue: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  scorePercent: {
    color: '#E94560',
    fontSize: 18,
    fontWeight: '700',
  },
  finishedText: {
    color: '#FFD700',
    fontSize: 22,
    fontWeight: 'bold',
    marginTop: 12,
  },
  recorderPanel: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    marginTop: 8,
  },
  panelTitle: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1,
  },
  recorderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  recButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E94560',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 50,
  },
  recButtonActive: {
    backgroundColor: '#B0344A',
  },
  recButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  recDot: {
    color: '#FFF',
    fontSize: 14,
  },
  recDotActive: {
    color: '#FFF',
    fontSize: 14,
  },
  recHint: {
    color: '#E94560',
    fontSize: 12,
    fontWeight: '600',
  },
  recHintMuted: {
    color: '#666',
    fontSize: 12,
    fontStyle: 'italic',
  },
  recMeta: {
    color: '#888',
    fontSize: 12,
  },
  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  clearAllText: {
    color: '#E74C3C',
    fontSize: 12,
    fontWeight: '600',
  },
  recordingsList: {
    width: '100%',
    gap: 6,
    marginTop: 4,
  },
  recordingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1A2440',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  recordingInfo: {
    flex: 1,
  },
  recordingName: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
  },
  recordingMeta: {
    color: '#888',
    fontSize: 11,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#2A2A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: {
    backgroundColor: '#E94560',
  },
  iconBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  transcriptBox: {
    backgroundColor: '#0F1A2E',
    borderRadius: 8,
    padding: 12,
    minHeight: 60,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  transcriptText: {
    color: '#FFF',
    fontSize: 14,
    lineHeight: 20,
  },
  transcriptInterim: {
    color: '#888',
    fontStyle: 'italic',
  },
});
