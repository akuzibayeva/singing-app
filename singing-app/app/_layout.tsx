import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { VoiceHealthOverlay } from '@/components/VoiceHealthOverlay';

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="onboard-name" options={{ headerShown: false }} />
        <Stack.Screen name="onboard-mascot" options={{ headerShown: false }} />
        <Stack.Screen name="onboard-level" options={{ headerShown: false }} />
        <Stack.Screen name="lesson" options={{ headerShown: false }} />
        <Stack.Screen name="repeat-game" options={{ headerShown: false }} />
        <Stack.Screen name="catch-game" options={{ headerShown: false }} />
        <Stack.Screen name="breathing" options={{ headerShown: false }} />
        <Stack.Screen name="voice-range" options={{ headerShown: false }} />
        <Stack.Screen name="free-play" options={{ headerShown: false }} />
        <Stack.Screen name="tongue-twisters" options={{ headerShown: false }} />
        <Stack.Screen name="vocalises" options={{ headerShown: false }} />
        <Stack.Screen name="ear-training" options={{ headerShown: false }} />
        <Stack.Screen name="postcards" options={{ headerShown: false }} />
        <Stack.Screen name="time-capsule" options={{ headerShown: false }} />
        <Stack.Screen name="studio" options={{ headerShown: false }} />
        <Stack.Screen name="parent-duets" options={{ headerShown: false }} />
        <Stack.Screen name="compose" options={{ headerShown: false }} />
        <Stack.Screen name="patterns" options={{ headerShown: false }} />
        <Stack.Screen name="long-note" options={{ headerShown: false }} />
        <Stack.Screen name="emotions" options={{ headerShown: false }} />
        <Stack.Screen name="vibrato" options={{ headerShown: false }} />
        <Stack.Screen name="harmony" options={{ headerShown: false }} />
        <Stack.Screen name="sight-singing" options={{ headerShown: false }} />
        <Stack.Screen name="collection" options={{ headerShown: false }} />
        <Stack.Screen name="quests" options={{ headerShown: false }} />
        <Stack.Screen name="shop" options={{ headerShown: false }} />
        <Stack.Screen name="world-trip" options={{ headerShown: false }} />
        <Stack.Screen name="story" options={{ headerShown: false }} />
        <Stack.Screen name="fairytales" options={{ headerShown: false }} />
        <Stack.Screen name="posture-check" options={{ headerShown: false }} />
        <Stack.Screen name="warmup" options={{ headerShown: false }} />
        <Stack.Screen name="instruments" options={{ headerShown: false }} />
        <Stack.Screen name="nature" options={{ headerShown: false }} />
        <Stack.Screen name="genres" options={{ headerShown: false }} />
        <Stack.Screen name="concert" options={{ headerShown: false }} />
        <Stack.Screen name="duel" options={{ headerShown: false }} />
        <Stack.Screen name="family" options={{ headerShown: false }} />
        <Stack.Screen name="challenge" options={{ headerShown: false }} />
        <Stack.Screen name="choir" options={{ headerShown: false }} />
        <Stack.Screen name="video" options={{ headerShown: false }} />
        <Stack.Screen name="portfolio" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
      </Stack>
      <VoiceHealthOverlay />
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
