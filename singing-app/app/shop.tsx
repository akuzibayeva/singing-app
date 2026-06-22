import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Mascot } from '@/components/Mascot';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { useUserProfile, type EquippedItems } from '@/hooks/useUserProfile';
import {
  CATEGORY_EMOJI,
  CATEGORY_LABELS,
  SHOP_ITEMS,
  type ShopCategory,
  type ShopItem,
} from '@/constants/shop';

// Фаза 5.3 README — магазин маскота. Слои-эмодзи поверх существующего
// маскота (без новых ассетов). Валюта приходит через ежедневные квесты
// (Фаза 5.2) и стартовый бонус.

const WELCOME_BONUS = 20;

export default function ShopScreen() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const [category, setCategory] = useState<ShopCategory>('hat');
  const [preview, setPreview] = useState<Partial<EquippedItems>>({});
  const greetedRef = useRef(false);
  const welcomeShownRef = useRef(false);

  useEffect(() => {
    voice.setEnabled(profile.voiceEnabled);
  }, [profile.voiceEnabled, voice]);

  // Стартовый бонус — один раз, при первом заходе.
  useEffect(() => {
    if (welcomeShownRef.current) return;
    welcomeShownRef.current = true;
    if (!profile.welcomeBonusClaimed) {
      update({
        coins: profile.coins + WELCOME_BONUS,
        welcomeBonusClaimed: true,
      });
      // Без setTimeout — iPhone Safari теряет user-gesture при задержке.
      voice.speak(
        `Подарок! Тебе ${WELCOME_BONUS} ноток на старт. Выбери, что надеть!`,
        { rate: 0.95, pitch: 1.25 },
      );
    } else if (!greetedRef.current) {
      greetedRef.current = true;
      voice.speak('Что наденем сегодня?', { rate: 0.95 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const items = useMemo(
    () => SHOP_ITEMS.filter(i => i.category === category),
    [category],
  );

  const buy = (item: ShopItem) => {
    if (profile.inventory.includes(item.id)) return;
    if (profile.coins < item.price) {
      voice.speak('Не хватает ноток. Выполни квесты!', { rate: 0.95 });
      return;
    }
    update({
      coins: profile.coins - item.price,
      inventory: [...profile.inventory, item.id],
      // Сразу надеваем то, что только что купили — это обычно ожидаемо.
      equipped: { ...profile.equipped, [item.category]: item.id },
    });
    setPreview(p => ({ ...p, [item.category]: undefined }));
    voice.speak('Куплено! Уже на мне!', { rate: 0.95, pitch: 1.25 });
  };

  const equip = (item: ShopItem) => {
    update({
      equipped: { ...profile.equipped, [item.category]: item.id },
    });
    setPreview(p => ({ ...p, [item.category]: undefined }));
  };

  const unequip = (cat: ShopCategory) => {
    update({ equipped: { ...profile.equipped, [cat]: null } });
    setPreview(p => ({ ...p, [cat]: undefined }));
  };

  const togglePreview = (item: ShopItem) => {
    setPreview(p => {
      const current = p[item.category];
      if (current === item.id) return { ...p, [item.category]: undefined };
      return { ...p, [item.category]: item.id };
    });
  };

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
        <Text style={styles.headerTitle}>Магазин</Text>
        <View style={styles.coinPill}>
          <Text style={styles.coinText}>🎵 {profile.coins}</Text>
        </View>
      </View>

      <View style={styles.previewCard}>
        <Mascot
          size={140}
          emotion="cheering"
          equippedOverride={preview}
        />
        <View style={styles.previewRight}>
          <Text style={styles.previewLabel}>Превью</Text>
          <EquippedLine name="Шляпа" id={preview.hat ?? profile.equipped.hat} onClear={() => unequip('hat')} />
          <EquippedLine name="Аксессуар" id={preview.accessory ?? profile.equipped.accessory} onClear={() => unequip('accessory')} />
          <EquippedLine name="Значок" id={preview.badge ?? profile.equipped.badge} onClear={() => unequip('badge')} />
        </View>
      </View>

      <View style={styles.tabsRow}>
        {(['hat', 'accessory', 'badge'] as ShopCategory[]).map(c => (
          <TouchableOpacity
            key={c}
            onPress={() => setCategory(c)}
            style={[styles.tab, category === c && styles.tabActive]}
          >
            <Text style={styles.tabEmoji}>{CATEGORY_EMOJI[c]}</Text>
            <Text style={[styles.tabLabel, category === c && styles.tabLabelActive]}>
              {CATEGORY_LABELS[c]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.grid}>
        {items.map(item => {
          const owned = profile.inventory.includes(item.id);
          const isEquipped = profile.equipped[item.category] === item.id;
          const previewActive = preview[item.category] === item.id;
          const affordable = profile.coins >= item.price;
          return (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.itemCard,
                isEquipped && styles.itemCardEquipped,
                previewActive && styles.itemCardPreview,
              ]}
              onPress={() => togglePreview(item)}
            >
              <Text style={styles.itemEmoji}>{item.emoji}</Text>
              <Text style={styles.itemName} numberOfLines={1}>
                {item.name}
              </Text>
              {owned ? (
                <TouchableOpacity
                  style={[styles.itemBtn, isEquipped ? styles.itemBtnEquipped : styles.itemBtnEquip]}
                  onPress={() => (isEquipped ? unequip(item.category) : equip(item))}
                >
                  <Text style={styles.itemBtnText}>
                    {isEquipped ? '✓ Надето' : 'Надеть'}
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.itemBtn, !affordable && styles.itemBtnDisabled]}
                  onPress={() => buy(item)}
                >
                  <Text style={styles.itemBtnText}>
                    🎵 {item.price}
                  </Text>
                </TouchableOpacity>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
        style={styles.questsLink}
        onPress={() => router.push('/quests' as any)}
      >
        <Text style={styles.questsLinkEmoji}>✅</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.questsLinkTitle}>Получить ещё нотки</Text>
          <Text style={styles.questsLinkHint}>Выполни ежедневные квесты</Text>
        </View>
        <Text style={styles.questsLinkChevron}>›</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function EquippedLine({
  name,
  id,
  onClear,
}: {
  name: string;
  id: string | null;
  onClear: () => void;
}) {
  const item = SHOP_ITEMS.find(i => i.id === id);
  return (
    <View style={styles.equipLine}>
      <Text style={styles.equipLineLabel}>{name}:</Text>
      <Text style={styles.equipLineValue}>
        {item ? `${item.emoji} ${item.name}` : '—'}
      </Text>
      {item && (
        <TouchableOpacity onPress={onClear} style={styles.equipClear}>
          <Text style={styles.equipClearText}>✕</Text>
        </TouchableOpacity>
      )}
    </View>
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
  coinPill: {
    backgroundColor: '#3A2F0A',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#FFD70066',
  },
  coinText: { color: '#FFD700', fontSize: 14, fontWeight: '800' },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FFD70044',
  },
  previewRight: { flex: 1, gap: 4 },
  previewLabel: {
    color: '#888',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  equipLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  equipLineLabel: { color: '#888', fontSize: 11, width: 70 },
  equipLineValue: { color: '#FFF', fontSize: 12, fontWeight: '700', flex: 1 },
  equipClear: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#3A1F1F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  equipClearText: { color: '#E74C3C', fontSize: 12, fontWeight: '700' },
  tabsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tab: {
    flex: 1,
    backgroundColor: '#16213E',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 2,
  },
  tabActive: { backgroundColor: '#3A2F0A', borderColor: '#FFD700' },
  tabEmoji: { fontSize: 20 },
  tabLabel: { color: '#888', fontSize: 11, fontWeight: '700' },
  tabLabelActive: { color: '#FFD700' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  itemCard: {
    flexBasis: '30%',
    flexGrow: 1,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderColor: '#2A2A4A',
    minWidth: 90,
  },
  itemCardEquipped: { borderColor: '#2ECC71' },
  itemCardPreview: { borderColor: '#FFD700', backgroundColor: '#3A2F0A' },
  itemEmoji: { fontSize: 36 },
  itemName: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  itemBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 4,
  },
  itemBtnDisabled: { backgroundColor: '#3A2A3A' },
  itemBtnEquip: { backgroundColor: '#3498DB' },
  itemBtnEquipped: { backgroundColor: '#2ECC71' },
  itemBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  questsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  questsLinkEmoji: { fontSize: 28 },
  questsLinkTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  questsLinkHint: { color: '#888', fontSize: 12, marginTop: 2 },
  questsLinkChevron: { color: '#666', fontSize: 24 },
});
