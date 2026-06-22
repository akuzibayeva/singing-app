import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useAudioPitch } from '@/hooks/useAudioPitch';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useRecorder } from '@/hooks/useRecorder';
import { useStudioRecordings } from '@/hooks/useStudioRecordings';
import { useUserProfile } from '@/hooks/useUserProfile';
import { FAMILY_AVATARS, getAvatar } from '@/constants/familyAvatars';

// Фаза 4.1 + 4.2 README — семейная группа и стена славы. Без сервера: всё
// живёт на одном устройстве. Родственники — это эмодзи+имя в профиле.
// Стена славы — отфильтрованные studio-записи с `forFamily=true`, к каждой
// можно записать голосовые реакции до 10 секунд (от лица любого члена семьи).

const MAX_REACTION_MS = 10000;

export default function FamilyScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const studio = useStudioRecordings();

  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [reactionTarget, setReactionTarget] = useState<string | null>(null); // recording id

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  const wallEntries = useMemo(
    () => studio.entries.filter(e => e.forFamily),
    [studio.entries],
  );

  const addMember = (name: string, avatarId: string) => {
    const member = {
      id: `fam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || getAvatar(avatarId)?.defaultLabel || 'Родственник',
      avatarId,
    };
    const newStickers: string[] = [];
    if (profile.familyMembers.length === 0 && !profile.stickers.includes('family-first')) {
      newStickers.push('family-first');
    }
    update({
      familyMembers: [...profile.familyMembers, member],
      stickers: newStickers.length
        ? [...new Set([...profile.stickers, ...newStickers])]
        : profile.stickers,
    });
    setAddMemberOpen(false);
  };

  const removeMember = (id: string) => {
    update({ familyMembers: profile.familyMembers.filter(m => m.id !== id) });
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
        <Text style={styles.backBtnText}>← На карту</Text>
      </TouchableOpacity>

      <View style={styles.heroRow}>
        <Mascot isSpeaking={voice.isSpeaking} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Моя семья</Text>
          <Text style={styles.sub}>
            {profile.familyMembers.length === 0
              ? 'Добавь родственников, чтобы они могли слушать твои песни'
              : 'Послушай записи или попроси кого-то оставить тебе аплодисменты'}
          </Text>
        </View>
      </View>

      {/* --- Члены семьи ----------------------------------------------- */}
      <Text style={styles.sectionTitle}>Кто в семье</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.membersRow}>
        {profile.familyMembers.map(m => {
          const av = getAvatar(m.avatarId);
          return (
            <TouchableOpacity
              key={m.id}
              style={styles.memberCard}
              onLongPress={() => {
                if (typeof window !== 'undefined' && window.confirm?.(`Удалить «${m.name}»?`)) {
                  removeMember(m.id);
                }
              }}
            >
              <Text style={styles.memberEmoji}>{av?.emoji ?? '🙂'}</Text>
              <Text style={styles.memberName} numberOfLines={1}>{m.name}</Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity style={styles.memberAdd} onPress={() => setAddMemberOpen(true)}>
          <Text style={styles.memberAddPlus}>+</Text>
          <Text style={styles.memberAddLabel}>Добавить</Text>
        </TouchableOpacity>
      </ScrollView>
      {profile.familyMembers.length > 0 && (
        <Text style={styles.hint}>Подсказка: долгое нажатие на родственника — удалить</Text>
      )}

      {/* --- Совместные режимы (4.3 / 4.4) ----------------------------- */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: '#3498DB' }]}
          onPress={() => router.push('/challenge' as any)}
        >
          <Text style={styles.actionEmoji}>🏆</Text>
          <Text style={styles.actionLabel}>Вызов другу</Text>
          <Text style={styles.actionHint}>Споёте по очереди</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: '#9B59B6' }]}
          onPress={() => router.push('/choir' as any)}
        >
          <Text style={styles.actionEmoji}>🎼</Text>
          <Text style={styles.actionLabel}>Семейный хор</Text>
          <Text style={styles.actionHint}>Запишем вместе</Text>
        </TouchableOpacity>
      </View>

      {/* --- Стена славы ----------------------------------------------- */}
      <Text style={styles.sectionTitle}>Стена славы</Text>
      {wallEntries.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            Тут пусто. В студии записи нажми «Показать семье», чтобы запись попала на эту стену.
          </Text>
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={() => router.push('/studio' as any)}
          >
            <Text style={styles.emptyBtnText}>🎙 В студию</Text>
          </TouchableOpacity>
        </View>
      ) : (
        wallEntries.map(rec => (
          <RecordingCard
            key={rec.id}
            rec={rec}
            members={profile.familyMembers}
            onReact={() => setReactionTarget(rec.id)}
          />
        ))
      )}

      {/* --- Модал: добавить родственника ----------------------------- */}
      <AddMemberModal
        visible={addMemberOpen}
        onCancel={() => setAddMemberOpen(false)}
        onAdd={addMember}
      />

      {/* --- Модал: записать реакцию --------------------------------- */}
      <ReactionModal
        recordingId={reactionTarget}
        members={profile.familyMembers}
        onClose={() => setReactionTarget(null)}
      />
    </ScrollView>
  );
}

// ----- Recording card ------------------------------------------------

function RecordingCard({
  rec,
  members,
  onReact,
}: {
  rec: ReturnType<typeof useStudioRecordings>['entries'][number];
  members: Array<{ id: string; name: string; avatarId: string }>;
  onReact: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const play = (id: string, src: string) => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setPlayingId(null);
      audioRef.current.onpause = () => setPlayingId(null);
    }
    audioRef.current.src = src;
    audioRef.current.play().then(() => setPlayingId(id)).catch(() => setPlayingId(null));
  };

  const stop = () => {
    audioRef.current?.pause();
    setPlayingId(null);
  };

  const date = new Date(rec.createdAt).toLocaleDateString('ru-RU');
  const dur = (rec.durationMs / 1000).toFixed(1);

  return (
    <View style={cardStyles.root}>
      <View style={cardStyles.headerRow}>
        <Text style={cardStyles.date}>⭐ {date}</Text>
        <Text style={cardStyles.duration}>{dur}с</Text>
      </View>

      <TouchableOpacity
        style={[cardStyles.playBtn, playingId === rec.id && cardStyles.playBtnActive]}
        onPress={() =>
          playingId === rec.id ? stop() : play(rec.id, rec.dataUrl)
        }
      >
        <Text style={cardStyles.playBtnText}>
          {playingId === rec.id ? '⏸ Пауза' : '▶ Послушать запись'}
        </Text>
      </TouchableOpacity>

      {/* Реакции */}
      {(rec.reactions?.length ?? 0) > 0 && (
        <View style={cardStyles.reactionsBlock}>
          <Text style={cardStyles.reactionsLabel}>Аплодисменты от семьи</Text>
          {rec.reactions!.map(r => {
            const member = members.find(m => m.id === r.memberId);
            const av = member ? getAvatar(member.avatarId) : undefined;
            return (
              <TouchableOpacity
                key={r.id}
                style={cardStyles.reactionRow}
                onPress={() =>
                  playingId === r.id ? stop() : play(r.id, r.dataUrl)
                }
              >
                <Text style={cardStyles.reactionEmoji}>{av?.emoji ?? '🙂'}</Text>
                <Text style={cardStyles.reactionName} numberOfLines={1}>
                  {member?.name ?? 'Кто-то'}
                </Text>
                <Text style={cardStyles.reactionPlay}>
                  {playingId === r.id ? '⏸' : '▶'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <TouchableOpacity style={cardStyles.reactBtn} onPress={onReact}>
        <Text style={cardStyles.reactBtnText}>📣 Записать реакцию</Text>
      </TouchableOpacity>
    </View>
  );
}

// ----- Add member modal ---------------------------------------------

function AddMemberModal({
  visible,
  onCancel,
  onAdd,
}: {
  visible: boolean;
  onCancel: () => void;
  onAdd: (name: string, avatarId: string) => void;
}) {
  const [name, setName] = useState('');
  const [avatarId, setAvatarId] = useState(FAMILY_AVATARS[0].id);

  useEffect(() => {
    if (visible) {
      setName(getAvatar(avatarId)?.defaultLabel ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pick = (id: string) => {
    setAvatarId(id);
    // Если ребёнок ничего не вводил — подставляем дефолтную подпись.
    const current = getAvatar(avatarId)?.defaultLabel;
    if (!name.trim() || name === current) {
      setName(getAvatar(id)?.defaultLabel ?? '');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={modalStyles.backdrop}>
        <View style={modalStyles.card}>
          <Text style={modalStyles.title}>Новый родственник</Text>

          <View style={modalStyles.avatarGrid}>
            {FAMILY_AVATARS.map(a => (
              <TouchableOpacity
                key={a.id}
                style={[
                  modalStyles.avatarBtn,
                  a.id === avatarId && modalStyles.avatarBtnActive,
                ]}
                onPress={() => pick(a.id)}
              >
                <Text style={modalStyles.avatarEmoji}>{a.emoji}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={modalStyles.label}>Как зовут?</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            style={modalStyles.input}
            maxLength={16}
            placeholder="Имя"
            placeholderTextColor="#888"
          />

          <View style={modalStyles.btnRow}>
            <TouchableOpacity style={modalStyles.secondaryBtn} onPress={onCancel}>
              <Text style={modalStyles.secondaryText}>Отмена</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={modalStyles.primaryBtn}
              onPress={() => onAdd(name, avatarId)}
            >
              <Text style={modalStyles.primaryText}>Добавить</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ----- Reaction modal -----------------------------------------------

function ReactionModal({
  recordingId,
  members,
  onClose,
}: {
  recordingId: string | null;
  members: Array<{ id: string; name: string; avatarId: string }>;
  onClose: () => void;
}) {
  const { profile, update } = useUserProfile();
  const studio = useStudioRecordings();
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);

  const audio = useAudioPitch();
  const recorder = useRecorder(audio.stream);
  const elapsedTickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Сбрасываем выбор при открытии/закрытии.
  useEffect(() => {
    if (!recordingId) {
      setSelectedMemberId(null);
      setElapsedMs(0);
      if (elapsedTickRef.current) clearInterval(elapsedTickRef.current);
      audio.stop();
      return;
    }
    setSelectedMemberId(members[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordingId]);

  const startRecording = useCallback(async () => {
    if (!selectedMemberId || !recordingId) return;
    if (!audio.isListening) {
      await audio.start();
    }
  }, [audio, selectedMemberId, recordingId]);

  // Когда поток появился — стартуем recorder и таймер. Авто-стоп через 10 сек.
  useEffect(() => {
    if (!recordingId) return;
    if (!audio.stream) return;
    if (recorder.isRecording) return;
    recorder.start();
    const startedAt = Date.now();
    elapsedTickRef.current = setInterval(() => {
      const e = Date.now() - startedAt;
      setElapsedMs(e);
      if (e >= MAX_REACTION_MS) {
        if (elapsedTickRef.current) clearInterval(elapsedTickRef.current);
        recorder.stop();
      }
    }, 100);
    return () => {
      if (elapsedTickRef.current) clearInterval(elapsedTickRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audio.stream, recordingId]);

  // Когда recorder завершился — сохраняем последнюю реакцию.
  const lastSavedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!recordingId || !selectedMemberId) return;
    const last = recorder.recordings[0];
    if (!last || last.id === lastSavedRef.current) return;
    lastSavedRef.current = last.id;
    // Конвертируем URL -> blob -> base64 через fetch.
    (async () => {
      try {
        const blob = await fetch(last.url).then(r => r.blob());
        await studio.addReaction(recordingId, selectedMemberId, blob, last.durationMs);
        if (!profile.stickers.includes('family-reaction')) {
          update({
            stickers: [...profile.stickers, 'family-reaction'],
          });
        }
      } catch {}
      audio.stop();
      onClose();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.recordings, recordingId, selectedMemberId]);

  const stopNow = () => {
    if (elapsedTickRef.current) clearInterval(elapsedTickRef.current);
    if (recorder.isRecording) recorder.stop();
  };

  if (!recordingId) return null;

  const noMembers = members.length === 0;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={modalStyles.backdrop}>
        <View style={modalStyles.card}>
          <Text style={modalStyles.title}>📣 Запиши реакцию</Text>

          {noMembers ? (
            <>
              <Text style={modalStyles.hint}>
                Сначала добавь хотя бы одного родственника.
              </Text>
              <TouchableOpacity style={modalStyles.primaryBtn} onPress={onClose}>
                <Text style={modalStyles.primaryText}>Понятно</Text>
              </TouchableOpacity>
            </>
          ) : !audio.stream ? (
            <>
              <Text style={modalStyles.label}>От кого?</Text>
              <View style={modalStyles.memberPicker}>
                {members.map(m => {
                  const av = getAvatar(m.avatarId);
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[
                        modalStyles.memberPick,
                        m.id === selectedMemberId && modalStyles.memberPickActive,
                      ]}
                      onPress={() => setSelectedMemberId(m.id)}
                    >
                      <Text style={modalStyles.memberPickEmoji}>{av?.emoji ?? '🙂'}</Text>
                      <Text style={modalStyles.memberPickName} numberOfLines={1}>
                        {m.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={modalStyles.hint}>
                Запись идёт до 10 секунд. Скажи аплодисменты, «браво!», или поддержи ребёнка словами.
              </Text>

              <View style={modalStyles.btnRow}>
                <TouchableOpacity style={modalStyles.secondaryBtn} onPress={onClose}>
                  <Text style={modalStyles.secondaryText}>Отмена</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={modalStyles.primaryBtn}
                  onPress={startRecording}
                  disabled={!selectedMemberId}
                >
                  <Text style={modalStyles.primaryText}>🎤 Записать</Text>
                </TouchableOpacity>
              </View>
              {audio.error && <Text style={modalStyles.errorText}>{audio.error}</Text>}
            </>
          ) : (
            <>
              <View style={modalStyles.recordingBox}>
                <Text style={modalStyles.recordingDot}>🔴</Text>
                <Text style={modalStyles.recordingTime}>
                  {(elapsedMs / 1000).toFixed(1)}с / {MAX_REACTION_MS / 1000}с
                </Text>
              </View>
              <TouchableOpacity style={modalStyles.primaryBtn} onPress={stopNow}>
                <Text style={modalStyles.primaryText}>⏹ Готово</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

// ----- Styles -------------------------------------------------------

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
  sub: { color: '#B0B0C8', fontSize: 13, marginTop: 4, lineHeight: 18 },
  sectionTitle: { color: '#FFF', fontSize: 16, fontWeight: '700', marginTop: 20, marginBottom: 10 },
  membersRow: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  memberCard: {
    width: 90,
    backgroundColor: '#2C2C42',
    borderRadius: 14,
    alignItems: 'center',
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#3A3A55',
  },
  memberEmoji: { fontSize: 44 },
  memberName: { color: '#FFF', fontSize: 13, fontWeight: '600', marginTop: 4 },
  memberAdd: {
    width: 90,
    backgroundColor: '#3A3A55',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#5DADE2',
    borderStyle: 'dashed',
  },
  memberAddPlus: { color: '#5DADE2', fontSize: 36, fontWeight: '900' },
  memberAddLabel: { color: '#5DADE2', fontSize: 12, fontWeight: '700' },
  hint: { color: '#888', fontSize: 12, marginTop: 6 },
  emptyBox: {
    backgroundColor: '#2C2C42',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
  },
  emptyText: { color: '#B0B0C8', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  emptyBtn: {
    backgroundColor: '#E94560',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    marginTop: 12,
  },
  emptyBtnText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
  actionBtn: {
    flex: 1,
    padding: 14,
    borderRadius: 14,
    alignItems: 'center',
    minHeight: 110,
    justifyContent: 'center',
  },
  actionEmoji: { fontSize: 32 },
  actionLabel: { color: '#FFF', fontSize: 15, fontWeight: '800', marginTop: 6 },
  actionHint: { color: '#FFFFFFCC', fontSize: 12, marginTop: 2 },
});

const cardStyles = StyleSheet.create({
  root: {
    backgroundColor: '#2C2C42',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FFD70044',
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  date: { color: '#FFD700', fontSize: 13, fontWeight: '700' },
  duration: { color: '#B0B0C8', fontSize: 13 },
  playBtn: {
    backgroundColor: '#3A3A55',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  playBtnActive: { backgroundColor: '#27AE60' },
  playBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  reactionsBlock: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#3A3A55',
  },
  reactionsLabel: { color: '#FFD700', fontSize: 12, fontWeight: '700', marginBottom: 8 },
  reactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  reactionEmoji: { fontSize: 22 },
  reactionName: { color: '#FFF', fontSize: 14, flex: 1 },
  reactionPlay: { color: '#5DADE2', fontSize: 18 },
  reactBtn: {
    backgroundColor: '#0F1A2E',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#5DADE2AA',
  },
  reactBtnText: { color: '#5DADE2', fontSize: 14, fontWeight: '700' },
});

const modalStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#00000099',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#1E1E2E',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: '#3A3A55',
  },
  title: { color: '#FFF', fontSize: 18, fontWeight: '800', marginBottom: 12 },
  label: { color: '#B0B0C8', fontSize: 13, marginTop: 10, marginBottom: 6 },
  hint: { color: '#B0B0C8', fontSize: 13, lineHeight: 18, marginTop: 8 },
  input: {
    backgroundColor: '#2C2C42',
    color: '#FFF',
    fontSize: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#3A3A55',
  },
  avatarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  avatarBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#2C2C42',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#3A3A55',
  },
  avatarBtnActive: { borderColor: '#FFD700', backgroundColor: '#3A3520' },
  avatarEmoji: { fontSize: 28 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: '#3A3A55',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  secondaryText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  primaryBtn: {
    flex: 1,
    backgroundColor: '#E94560',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
  memberPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  memberPick: {
    width: 80,
    paddingVertical: 8,
    backgroundColor: '#2C2C42',
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#3A3A55',
  },
  memberPickActive: { borderColor: '#FFD700' },
  memberPickEmoji: { fontSize: 28 },
  memberPickName: { color: '#FFF', fontSize: 12, marginTop: 2 },
  recordingBox: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  recordingDot: { fontSize: 28 },
  recordingTime: { color: '#FFF', fontSize: 24, fontWeight: '900' },
  errorText: { color: '#E74C3C', fontSize: 13, marginTop: 8 },
});
