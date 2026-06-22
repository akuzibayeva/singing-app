import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { Mascot } from '@/components/Mascot';
import { LEVELS, type LevelDef } from '@/constants/levels';

export default function OnboardLevelScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    if (!voice.supported) return;
    const t = setTimeout(
      () =>
        voice.speak(
          profile.name
            ? `Очень приятно, ${profile.name}! Выбери уровень — какой тебе подходит?`
            : 'Выбери уровень — какой тебе подходит?',
        ),
      500,
    );
    return () => {
      clearTimeout(t);
      voice.stop();
    };
  }, [voice.supported]);

  const handleConfirm = () => {
    if (!selected) return;
    voice.stop();
    update({ level: selected as 1 | 2 | 3 | 4, onboarded: true });
    // Перед первым уроком — короткий тест диапазона, чтобы ноты сразу легли
    // в удобную тональность. На voice-range есть «Пропустить».
    router.push('/voice-range?onboarding=1' as any);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Mascot isSpeaking={voice.isSpeaking} size={64} />
      <Text style={styles.greeting}>
        {profile.name ? `Привет, ${profile.name}! 👋` : 'Привет! 👋'}
      </Text>
      <Text style={styles.title}>Выбери свой уровень</Text>
      <Text style={styles.subtitle}>Мы подберём подходящие упражнения</Text>

      <View style={styles.cards}>
        {LEVELS.map(level => (
          <LevelCard
            key={level.id}
            level={level}
            isSelected={selected === level.id}
            onPress={() => setSelected(level.id)}
          />
        ))}
      </View>

      <TouchableOpacity
        style={[styles.button, !selected && styles.buttonDisabled]}
        disabled={!selected}
        onPress={handleConfirm}
      >
        <Text style={styles.buttonText}>Начать урок! 🎵</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function LevelCard({
  level,
  isSelected,
  onPress,
}: {
  level: LevelDef;
  isSelected: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.card, isSelected && { borderColor: level.color, borderWidth: 3 }]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <View style={[styles.cardIcon, { backgroundColor: level.color + '22' }]}>
        <Text style={styles.cardEmoji}>{level.emoji}</Text>
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardName}>{level.name}</Text>
        <Text style={styles.cardDesc}>{level.description}</Text>
        <Text style={styles.cardAge}>{level.ageLabel}</Text>
      </View>
      {isSelected && (
        <View style={[styles.checkmark, { backgroundColor: level.color }]}>
          <Text style={styles.checkmarkText}>✓</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#1A1A2E',
    padding: 24,
    paddingTop: 60,
    paddingBottom: 40,
    alignItems: 'center',
    gap: 16,
  },
  greeting: {
    fontSize: 22,
    color: '#FFD700',
    fontWeight: '700',
    textAlign: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#AAAAAA',
    textAlign: 'center',
  },
  cards: {
    width: '100%',
    maxWidth: 400,
    gap: 12,
    marginTop: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 16,
    borderWidth: 2,
    borderColor: '#2A2A4A',
    gap: 14,
  },
  cardIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardEmoji: {
    fontSize: 28,
  },
  cardBody: {
    flex: 1,
    gap: 2,
  },
  cardName: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  cardDesc: {
    color: '#AAAAAA',
    fontSize: 13,
    lineHeight: 18,
  },
  cardAge: {
    color: '#666',
    fontSize: 11,
    marginTop: 2,
  },
  checkmark: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkmarkText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  button: {
    backgroundColor: '#E94560',
    paddingHorizontal: 48,
    paddingVertical: 16,
    borderRadius: 50,
    marginTop: 8,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
});
