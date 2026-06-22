import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { Mascot } from '@/components/Mascot';

export default function OnboardNameScreen() {
  const { update } = useUserProfile();
  const voice = useMascotVoice();
  const [name, setName] = useState('');
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!voice.supported) return;
    // Без setTimeout — iPhone Safari теряет user-gesture при задержке.
    voice.speak('Как тебя зовут? Напиши своё имя.');
    return () => {
      voice.stop();
    };
  }, [voice.supported]);

  const handleNext = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      inputRef.current?.focus();
      voice.speak('Сначала напиши, как тебя зовут.');
      return;
    }
    voice.stop();
    update({ name: trimmed });
    router.push('/onboard-mascot' as any);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.content}>
        <Mascot isSpeaking={voice.isSpeaking} size={72} />
        <Text style={styles.title}>Как тебя зовут?</Text>
        <Text style={styles.subtitle}>Введи своё имя, чтобы мы могли приветствовать тебя</Text>

        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholder="Например: Саша"
          placeholderTextColor="#555"
          value={name}
          onChangeText={setName}
          onSubmitEditing={handleNext}
          returnKeyType="next"
          autoFocus
          maxLength={30}
        />

        <TouchableOpacity
          style={[styles.button, !name.trim() && styles.buttonDisabled]}
          onPress={handleNext}
        >
          <Text style={styles.buttonText}>Продолжить →</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1A1A2E',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 20,
  },
  emoji: {
    fontSize: 64,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: '#AAAAAA',
    textAlign: 'center',
    lineHeight: 22,
  },
  input: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#16213E',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#2A2A4A',
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '600',
    paddingHorizontal: 20,
    paddingVertical: 16,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#E94560',
    paddingHorizontal: 48,
    paddingVertical: 16,
    borderRadius: 50,
    marginTop: 8,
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
