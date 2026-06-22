import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { Mascot } from '@/components/Mascot';
import { MASCOTS, getMascot, type MascotCharacter, type MascotType } from '@/constants/mascots';

export default function OnboardMascotScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const [selected, setSelected] = useState<MascotType | null>(null);
  const lastPlayedRef = useRef<MascotType | null>(null);
  const isReturningRef = useRef(profile.onboarded);

  // Вступительная фраза — стандартным голосом ассистента (пока маскот не выбран).
  useEffect(() => {
    if (!voice.supported) return;
    const t = setTimeout(() => {
      const text = profile.name
        ? `${profile.name}, выбери себе друга, который будет петь с тобой!`
        : 'Выбери себе друга, который будет петь с тобой!';
      voice.speak(text);
    }, 500);
    return () => {
      clearTimeout(t);
      voice.stop();
    };
  }, [voice.supported]);

  // Когда ребёнок тапает по маскоту — он сам представляется своим голосом,
  // зачитывая собственное описание. Так ребёнок слышит и характер, и за что отвечает.
  const handleSelect = (m: MascotCharacter) => {
    setSelected(m.id);
    if (lastPlayedRef.current === m.id) return;
    lastPlayedRef.current = m.id;
    const text = `Привет! Я ${m.name}. ${m.description}.`;
    voice.speak(text, { pitch: m.voice.pitch, rate: m.voice.rate });
  };

  const handleConfirm = () => {
    if (!selected) return;
    voice.stop();
    update({ mascotType: selected });
    // Старый профиль (уже прошёл level) — возвращаемся в карту.
    // Новый — продолжаем онбординг к выбору уровня.
    if (isReturningRef.current) {
      router.replace('/(tabs)' as any);
    } else {
      router.push('/onboard-level' as any);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Кто будет петь с тобой?</Text>
      <Text style={styles.subtitle}>Нажми на друга — он скажет «Привет!»</Text>

      <View style={styles.grid}>
        {MASCOTS.map(m => (
          <MascotCard
            key={m.id}
            mascot={m}
            isSelected={selected === m.id}
            onPress={() => handleSelect(m)}
          />
        ))}
      </View>

      <TouchableOpacity
        style={[styles.confirmBtn, !selected && styles.confirmBtnDisabled]}
        disabled={!selected}
        onPress={handleConfirm}
      >
        <Text style={styles.confirmText}>
          {selected ? `Выбираю ${getMascot(selected).name}! ✓` : 'Выбери друга'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function MascotCard({
  mascot,
  isSelected,
  onPress,
}: {
  mascot: MascotCharacter;
  isSelected: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.card,
        { borderColor: isSelected ? mascot.color : '#2A2A4A', borderWidth: isSelected ? 3 : 2 },
      ]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <View style={[styles.cardIconBg, { backgroundColor: mascot.color + '22' }]}>
        <Mascot
          type={mascot.id}
          stage={1}
          size={56}
          emotion={isSelected ? 'singing' : 'idle'}
        />
      </View>
      <Text style={styles.cardName}>{mascot.name}</Text>
      <Text style={styles.cardDesc}>{mascot.description}</Text>
      {isSelected && (
        <View style={[styles.checkmark, { backgroundColor: mascot.color }]}>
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
    gap: 12,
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
    marginBottom: 8,
  },
  grid: {
    width: '100%',
    maxWidth: 400,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  card: {
    width: '47%',
    backgroundColor: '#16213E',
    borderRadius: 18,
    padding: 14,
    alignItems: 'center',
    gap: 6,
    position: 'relative',
    minHeight: 180,
  },
  cardIconBg: {
    width: 90,
    height: 90,
    borderRadius: 45,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  cardName: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  cardDesc: {
    color: '#AAA',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 15,
  },
  checkmark: {
    position: 'absolute',
    top: 8,
    right: 8,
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
  confirmBtn: {
    backgroundColor: '#E94560',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 50,
    marginTop: 16,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  confirmBtnDisabled: {
    opacity: 0.4,
  },
  confirmText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
  },
});
