import { useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile } from '@/hooks/useUserProfile';
import {
  downloadPortfolio,
  generatePortfolioDataUrl,
} from '@/utils/portfolio';

// Фаза 6.3 README — портфолио юного певца. Экран показывает превью
// сгенерированного PNG и предлагает скачать. По первому заходу — стикер.

export default function PortfolioScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();

  // Прикидываем «сколько месяцев поёт»: считаем от самой ранней даты
  // в minutesByDate (если есть) или просто 1.
  const monthsActive = useMemo(() => {
    const dates = Object.keys(profile.stats.minutesByDate);
    if (dates.length === 0) return 1;
    const earliest = dates.sort()[0];
    const earliestMs = new Date(earliest).getTime();
    const months = Math.round((Date.now() - earliestMs) / (1000 * 60 * 60 * 24 * 30));
    return Math.max(1, months);
  }, [profile.stats.minutesByDate]);

  const dataUrl = useMemo(
    () => generatePortfolioDataUrl({ profile, monthsActive }),
    [profile, monthsActive],
  );

  // Стикер за первый просмотр портфолио — это вау-момент по README.
  const [grantedSticker, setGrantedSticker] = useState(false);
  useEffect(() => {
    if (grantedSticker) return;
    if (profile.stickers.includes('portfolio-first')) return;
    setGrantedSticker(true);
    update({
      stickers: [...profile.stickers, 'portfolio-first'],
      coins: profile.coins + 5,
    });
    setTimeout(
      () => voice.speak('Это твоё портфолио! Можно показать бабушке.', { rate: 0.95 }),
      400,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onDownload = () => {
    if (!dataUrl) return;
    const ts = new Date().toISOString().slice(0, 10);
    downloadPortfolio(dataUrl, `portfolio-${profile.name || 'me'}-${ts}.png`);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
        <Text style={styles.backBtnText}>← На карту</Text>
      </TouchableOpacity>

      <View style={styles.heroRow}>
        <Mascot isSpeaking={voice.isSpeaking} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Моё портфолио 📔</Text>
          <Text style={styles.sub}>Покажи бабушке, как ты растёшь!</Text>
        </View>
      </View>

      {dataUrl ? (
        <View style={styles.previewWrap}>
          <Image
            source={{ uri: dataUrl }}
            style={{ width: '100%', aspectRatio: 1080 / 1350, borderRadius: 12 }}
            resizeMode="contain"
          />
        </View>
      ) : (
        <View style={styles.previewWrap}>
          <Text style={styles.errorText}>
            Не удалось собрать портфолио. Открой в браузере.
          </Text>
        </View>
      )}

      <TouchableOpacity
        style={[styles.bigBtn, !dataUrl && styles.bigBtnDisabled]}
        disabled={!dataUrl}
        onPress={onDownload}
      >
        <Text style={styles.bigBtnText}>⬇ Скачать картинку</Text>
      </TouchableOpacity>

      <Text style={styles.hint}>
        Каждый раз, когда возвращаешься, портфолио обновляется — со всеми
        новыми звёздами и стикерами.
      </Text>
    </ScrollView>
  );
}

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
  sub: { color: '#B0B0C8', fontSize: 14, marginTop: 4 },
  previewWrap: {
    backgroundColor: '#000',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#FFD70044',
  },
  bigBtn: {
    backgroundColor: '#E94560',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 18,
  },
  bigBtnDisabled: { opacity: 0.4 },
  bigBtnText: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  hint: { color: '#888', fontSize: 13, marginTop: 14, textAlign: 'center', lineHeight: 18 },
  errorText: { color: '#E74C3C', fontSize: 14, padding: 20 },
});
