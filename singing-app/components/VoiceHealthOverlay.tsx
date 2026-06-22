import { useEffect, useRef } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useVoiceHealth } from '@/hooks/useVoiceHealth';

// Глобальный overlay «голос устал» (Фаза 8.1 README). Монтируется один раз в
// корневом layout — следит за useVoiceHealth и поднимает модалку при
// достижении мягкого / среднего / жёсткого порога.

const COPY = {
  soft: {
    emoji: '💧',
    title: 'Давай попьём водички!',
    body: 'Ты поёшь уже {min} мин. Глоточек воды — и продолжим.',
    primary: 'Окей, пью',
    secondary: 'Ещё чуть-чуть',
    emotion: 'happy' as const,
  },
  medium: {
    emoji: '😌',
    title: 'Мой голос немножко устал',
    body: 'Ты поёшь {min} мин подряд. Давай отдохнём и поиграем тихо?',
    primary: 'Поиграть тихо',
    secondary: 'Ещё немного',
    emotion: 'sad' as const,
  },
  hard: {
    emoji: '💤',
    title: 'Давай продолжим позже',
    body: 'Ты молодец, {min} мин пения! Голосу нужен отдых. Завтра споём ещё.',
    primary: 'Хорошо, отдохну',
    secondary: 'Скрыть',
    emotion: 'sleeping' as const,
  },
};

export function VoiceHealthOverlay() {
  const { level, minutes, shouldPrompt, markPrompted, snooze } = useVoiceHealth();
  const voice = useMascotVoice();
  const spokenForRef = useRef<string | null>(null);

  // Когда модалка поднимается впервые на новом уровне — озвучиваем голосом маскота.
  useEffect(() => {
    if (!shouldPrompt || level === 'idle') return;
    const key = `${level}-${Math.floor(minutes)}`;
    if (spokenForRef.current === key) return;
    spokenForRef.current = key;
    const copy = COPY[level];
    const phrase = copy.title;
    const t = setTimeout(() => voice.speak(phrase, { rate: 0.95 }), 200);
    return () => clearTimeout(t);
  }, [shouldPrompt, level, minutes, voice]);

  if (!shouldPrompt || level === 'idle') return null;
  const copy = COPY[level];
  const minsRounded = Math.round(minutes);
  const body = copy.body.replace('{min}', String(minsRounded));

  const handlePrimary = () => {
    voice.stop();
    if (level === 'medium') {
      markPrompted('medium');
      router.push('/ear-training' as any);
      return;
    }
    if (level === 'hard') {
      markPrompted('hard');
      router.replace('/(tabs)' as any);
      return;
    }
    // soft — просто подтверждаем
    snooze(120_000);
  };

  const handleSecondary = () => {
    voice.stop();
    // На hard «скрыть» означает «не дёргай меня снова в этой сессии».
    if (level === 'hard') {
      markPrompted('hard');
      snooze(15 * 60_000);
      return;
    }
    snooze(90_000);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleSecondary}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Mascot size={88} emotion={copy.emotion} />
          <Text style={styles.emoji}>{copy.emoji}</Text>
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.body}>{body}</Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={handlePrimary}>
            <Text style={styles.primaryBtnText}>{copy.primary}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={handleSecondary}>
            <Text style={styles.secondaryBtnText}>{copy.secondary}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000C',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#16213E',
    borderRadius: 22,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  emoji: { fontSize: 32 },
  title: {
    color: '#FFD700',
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  body: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
    marginVertical: 4,
  },
  primaryBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingHorizontal: 32,
    paddingVertical: 12,
    marginTop: 8,
  },
  primaryBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  secondaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 2,
  },
  secondaryBtnText: { color: '#888', fontSize: 13, fontWeight: '600' },
});
