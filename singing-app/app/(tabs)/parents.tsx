import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useStreak } from '@/hooks/useStreak';
import { useMascotVoice } from '@/hooks/useMascotVoice';
import { STICKERS } from '@/constants/stickers';
import { listAdaptationsForProfile } from '@/utils/songAdaptation';

const NOTE_NAMES_RU = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];

function midiLabel(midi: number): string {
  const idx = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES_RU[idx]}${oct}`;
}

function lastNDays(n: number): string[] {
  const out: string[] = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d);
    x.setDate(d.getDate() - i);
    out.push(
      `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`,
    );
  }
  return out;
}

export default function ParentsScreen() {
  const { profile, reset } = useUserProfile();
  const { streak } = useStreak();
  const [unlocked, setUnlocked] = useState(false);
  const [answer, setAnswer] = useState('');

  const a = 7;
  const b = 5;
  const correct = a + b;

  if (!unlocked) {
    return (
      <View style={styles.lockContainer}>
        <Text style={styles.lockEmoji}>🔒</Text>
        <Text style={styles.lockTitle}>Раздел для родителей</Text>
        <Text style={styles.lockHint}>Реши пример, чтобы войти:</Text>
        <Text style={styles.lockMath}>{a} + {b} = ?</Text>
        <TextInput
          style={styles.lockInput}
          value={answer}
          onChangeText={setAnswer}
          keyboardType="numeric"
          maxLength={3}
        />
        <TouchableOpacity
          style={styles.lockBtn}
          onPress={() => {
            if (parseInt(answer, 10) === correct) setUnlocked(true);
            else setAnswer('');
          }}
        >
          <Text style={styles.lockBtnText}>Войти</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const days = lastNDays(7);
  const weekMinutes = days.reduce(
    (sum, d) => sum + (profile.stats.minutesByDate[d] ?? 0),
    0,
  );
  const totalNotes = profile.stats.notesAttempted;
  const hitRate = totalNotes > 0 ? Math.round((profile.stats.notesHit / totalNotes) * 100) : 0;
  const maxDayMinutes = Math.max(1, ...days.map(d => profile.stats.minutesByDate[d] ?? 0));

  const noteHits = Object.entries(profile.stats.hitsByMidi)
    .map(([midi, h]) => ({
      midi: Number(midi),
      hit: h.hit,
      miss: h.miss,
      total: h.hit + h.miss,
      rate: h.hit / Math.max(1, h.hit + h.miss),
    }))
    .sort((a, b) => b.total - a.total);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Прогресс {profile.name && `· ${profile.name}`}</Text>

      <View style={styles.statsGrid}>
        <StatCard label="Звёзды" value={`${profile.totalStars} ⭐`} color="#FFD700" />
        <StatCard label="Стрик" value={`${streak} 🔥`} color="#FF6B3D" />
        <StatCard label="Точность" value={`${hitRate}%`} color="#2ECC71" />
        <StatCard label="Уроков" value={String(profile.lessonsCompleted.length)} color="#9B59B6" />
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>За неделю — {weekMinutes} мин</Text>
        <View style={styles.barChart}>
          {days.map(d => {
            const m = profile.stats.minutesByDate[d] ?? 0;
            const h = (m / maxDayMinutes) * 80;
            const dayLabel = d.slice(8);
            return (
              <View key={d} style={styles.barColumn}>
                <View style={styles.barWrap}>
                  <View style={[styles.bar, { height: h }]} />
                </View>
                <Text style={styles.barLabel}>{dayLabel}</Text>
                {m > 0 && <Text style={styles.barValue}>{m}м</Text>}
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Диапазон голоса</Text>
        {profile.vocalRange ? (
          <>
            <Text style={styles.rangeText}>
              <Text style={{ color: '#3498DB', fontSize: 22 }}>{midiLabel(profile.vocalRange.lowMidi)}</Text>
              {'  —  '}
              <Text style={{ color: '#E74C3C', fontSize: 22 }}>{midiLabel(profile.vocalRange.highMidi)}</Text>
            </Text>
            <Text style={styles.smallText}>
              {profile.vocalRange.highMidi - profile.vocalRange.lowMidi} полутонов
            </Text>
            <Text style={styles.smallText}>
              Проверено: {new Date(profile.vocalRange.testedAt).toLocaleDateString('ru-RU')}
            </Text>
          </>
        ) : (
          <Text style={styles.smallText}>Ещё не проверял — попроси ребёнка пройти тест в карте</Text>
        )}
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Точность по нотам</Text>
        {noteHits.length === 0 ? (
          <Text style={styles.smallText}>Пока нет данных. Пройдите урок!</Text>
        ) : (
          noteHits.slice(0, 8).map(n => (
            <View key={n.midi} style={styles.noteStatRow}>
              <Text style={styles.noteStatLabel}>{midiLabel(n.midi)}</Text>
              <View style={styles.noteStatBarOuter}>
                <View
                  style={[
                    styles.noteStatBarInner,
                    {
                      width: `${Math.round(n.rate * 100)}%` as any,
                      backgroundColor: n.rate > 0.7 ? '#2ECC71' : n.rate > 0.4 ? '#F39C12' : '#E74C3C',
                    },
                  ]}
                />
              </View>
              <Text style={styles.noteStatValue}>{Math.round(n.rate * 100)}%</Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Стикеры — {profile.stickers.length} / {STICKERS.length}</Text>
        <View style={styles.stickerWrap}>
          {STICKERS.map(s => {
            const earned = profile.stickers.includes(s.id);
            return (
              <Text key={s.id} style={[styles.stickerEmoji, !earned && { opacity: 0.2 }]}>
                {s.emoji}
              </Text>
            );
          })}
        </View>
      </View>

      <TouchableOpacity style={styles.linkPanel} onPress={() => router.push('/collection' as any)}>
        <Text style={styles.linkPanelEmoji}>🏆</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkPanelTitle}>Моя коллекция</Text>
          <Text style={styles.linkPanelHint}>Личные рекорды, любимые ноты, стикеры</Text>
        </View>
        <Text style={styles.linkPanelChevron}>›</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.linkPanel} onPress={() => router.push('/time-capsule' as any)}>
        <Text style={styles.linkPanelEmoji}>📦</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkPanelTitle}>Капсула времени</Text>
          <Text style={styles.linkPanelHint}>Архив записей по месяцам — голос с течением времени</Text>
        </View>
        <Text style={styles.linkPanelChevron}>›</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.linkPanel} onPress={() => router.push('/postcards' as any)}>
        <Text style={styles.linkPanelEmoji}>💌</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkPanelTitle}>Открытки за достижения</Text>
          <Text style={styles.linkPanelHint}>Скачать PNG и отправить родственникам</Text>
        </View>
        <Text style={styles.linkPanelChevron}>›</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkPanel}
        onPress={() => router.push('/parent-duets?mode=record' as any)}
      >
        <Text style={styles.linkPanelEmoji}>🎤</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkPanelTitle}>Записать партию для дуэта</Text>
          <Text style={styles.linkPanelHint}>Спойте куплет — ребёнок будет петь с вами</Text>
        </View>
        <Text style={styles.linkPanelChevron}>›</Text>
      </TouchableOpacity>

      <VoiceHealthPanel />

      <AdaptationPanel />

      <TtsVoicePanel />

      <IntroSettingsPanel />

      <TouchableOpacity
        style={styles.dangerBtn}
        onPress={() => {
          if (typeof window !== 'undefined' && window.confirm?.('Сбросить весь прогресс?')) {
            reset();
            router.replace('/welcome' as any);
          }
        }}
      >
        <Text style={styles.dangerText}>Сбросить прогресс</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// Фаза 2.3 README — что приложение упрощает у ребёнка автоматически.
// Показываем «оригинал → замена» для всех нот, где промахов больше 60%
// при минимум 3 попытках. Если данных мало или ребёнок справляется —
// панель показывает дружелюбное сообщение.
function AdaptationPanel() {
  const { profile } = useUserProfile();
  const adaptations = listAdaptationsForProfile(
    profile.stats.hitsByMidi,
    profile.vocalRange,
  );

  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>Что приложение упрощает</Text>
      {adaptations.length === 0 ? (
        <Text style={styles.smallText}>
          Пока ничего — ребёнок справляется со всеми нотами 👍
        </Text>
      ) : (
        <>
          <Text style={styles.smallText}>
            Эти ноты ребёнок чаще промахивает. В песнях они автоматически
            заменяются на удобных соседей — без негатива и без объяснений.
          </Text>
          {adaptations.map(a => (
            <View key={a.originalMidi} style={adaptStyles.row}>
              <Text style={adaptStyles.originalNote}>{midiLabel(a.originalMidi)}</Text>
              <Text style={adaptStyles.arrow}>→</Text>
              <Text style={adaptStyles.newNote}>
                {a.newMidi !== null ? midiLabel(a.newMidi) : '—'}
              </Text>
              <View style={{ flex: 1 }} />
              <Text style={adaptStyles.meta}>
                {Math.round(a.missRate * 100)}% мимо · {a.attempts} попыток
              </Text>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

// Голос маскота (TTS). Дефолт useMascotVoice часто упирается в системный
// «Yuri» — он звучит как робот. Здесь родитель может выбрать любой доступный
// русский голос с превью. Список голосов берётся из браузера в рантайме —
// разные ОС и браузеры дают разный набор.
function TtsVoicePanel() {
  const { profile, update } = useUserProfile();
  const voice = useMascotVoice();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  // Голоса в браузере подгружаются асинхронно — слушаем onvoiceschanged
  // и обновляем список. Один раз на маунт.
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refresh = () => {
      const all = window.speechSynthesis.getVoices();
      // Только русские — иначе ребёнок выберет английский голос для русских
      // фраз и услышит транслитерацию.
      setVoices(all.filter(v => v.lang.startsWith('ru')));
    };
    refresh();
    const prev = window.speechSynthesis.onvoiceschanged;
    window.speechSynthesis.onvoiceschanged = refresh;
    return () => {
      window.speechSynthesis.onvoiceschanged = prev;
    };
  }, []);

  const preview = (voiceURI: string | null) => {
    voice.stop();
    // Временно подменяем выбор через update — useMascotVoice перечитает.
    // Прежнее значение возвращать не надо: пользователь сам решает, остаться
    // ли на этом голосе. Перед speak ждём микропаузу, чтобы pickVoice
    // успел отработать.
    update({ ttsVoiceURI: voiceURI });
    setTimeout(() => voice.speak('Привет! Я твой друг-маскот.', { rate: 0.95 }), 150);
  };

  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>Голос маскота</Text>
      {voices.length === 0 ? (
        <Text style={styles.smallText}>
          В этом браузере нет русских голосов. Попробуйте Chrome или Safari.
        </Text>
      ) : (
        <>
          <Text style={styles.smallText}>
            Нажмите на голос, чтобы услышать пример. Выбранный будет
            использоваться маскотом.
          </Text>
          <TouchableOpacity
            style={[
              ttsStyles.row,
              profile.ttsVoiceURI === null && ttsStyles.rowActive,
            ]}
            onPress={() => preview(null)}
          >
            <Text style={ttsStyles.name}>Авто (по умолчанию)</Text>
            <Text style={ttsStyles.preview}>▶</Text>
          </TouchableOpacity>
          {voices.map(v => (
            <TouchableOpacity
              key={v.voiceURI}
              style={[
                ttsStyles.row,
                profile.ttsVoiceURI === v.voiceURI && ttsStyles.rowActive,
              ]}
              onPress={() => preview(v.voiceURI)}
            >
              <View style={{ flex: 1 }}>
                <Text style={ttsStyles.name}>{v.name}</Text>
                <Text style={ttsStyles.meta}>{v.lang}</Text>
              </View>
              <Text style={ttsStyles.preview}>▶</Text>
            </TouchableOpacity>
          ))}
        </>
      )}
    </View>
  );
}

// Настройки мини-историй (Фаза 3.1). Тумблер «Показывать перед уроками» +
// кнопка «Сбросить просмотренные», чтобы родитель мог снова показать ребёнку
// интро (например, после большого перерыва).
function IntroSettingsPanel() {
  const { profile, update } = useUserProfile();
  const seenCount = profile.seenIntros.length;

  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>Мини-истории перед уроками</Text>

      <View style={vhStyles.toggleRow}>
        <View style={{ flex: 1 }}>
          <Text style={vhStyles.toggleLabel}>Показывать интро</Text>
          <Text style={styles.smallText}>
            Короткая анимация-история перед первым заходом на урок или игру
          </Text>
        </View>
        <ToggleButton
          on={profile.introsEnabled}
          onPress={() => update({ introsEnabled: !profile.introsEnabled })}
        />
      </View>

      {seenCount > 0 && (
        <TouchableOpacity
          style={vhStyles.resetBtn}
          onPress={() => update({ seenIntros: [] })}
        >
          <Text style={vhStyles.resetBtnText}>
            Показать заново ({seenCount} {seenCount === 1 ? 'история' : 'историй'})
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={[styles.statCard, { borderColor: color + '55' }]}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// Настройки «здоровья голоса» (Фаза 8) — пороги таймера и тумблеры для
// осанки и разогрева. Изменения немедленно применяются к глобальному синглтону
// useVoiceHealth (через useEffect внутри хука).
function VoiceHealthPanel() {
  const { profile, update } = useUserProfile();
  const vh = profile.voiceHealth;

  const setField = (patch: Partial<typeof vh>) => {
    update({ voiceHealth: { ...vh, ...patch } });
  };

  // Готовые наборы порогов — попробовали индивидуальные слайдеры, но для
  // родителей это перебор. Три «уровня бережности» закрывают весь сценарий.
  const presets = [
    { id: 'gentle', label: 'Бережно', soft: 5, medium: 10, hard: 15 },
    { id: 'normal', label: 'Обычно', soft: 8, medium: 16, hard: 24 },
    { id: 'relaxed', label: 'Свободно', soft: 12, medium: 22, hard: 30 },
  ];
  const currentPreset = presets.find(
    p => p.soft === vh.softMin && p.medium === vh.mediumMin && p.hard === vh.hardMin,
  )?.id;

  const days = lastNDays(7);
  const weekSingMinutes = days.reduce((s, d) => s + (vh.singMinutesByDate[d] ?? 0), 0);

  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>Здоровье голоса</Text>

      <View style={vhStyles.toggleRow}>
        <View style={{ flex: 1 }}>
          <Text style={vhStyles.toggleLabel}>Таймер голоса</Text>
          <Text style={styles.smallText}>
            Маскот предложит паузу, когда ребёнок поёт слишком долго
          </Text>
        </View>
        <ToggleButton on={vh.enabled} onPress={() => setField({ enabled: !vh.enabled })} />
      </View>

      {vh.enabled && (
        <View style={vhStyles.presetRow}>
          {presets.map(p => {
            const active = currentPreset === p.id;
            return (
              <TouchableOpacity
                key={p.id}
                style={[vhStyles.presetBtn, active && vhStyles.presetBtnOn]}
                onPress={() =>
                  setField({ softMin: p.soft, mediumMin: p.medium, hardMin: p.hard })
                }
              >
                <Text style={[vhStyles.presetLabel, active && vhStyles.presetLabelOn]}>
                  {p.label}
                </Text>
                <Text style={[vhStyles.presetMins, active && vhStyles.presetLabelOn]}>
                  {p.soft}/{p.medium}/{p.hard} мин
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <Text style={vhStyles.weekText}>
        Активное пение за неделю: <Text style={{ color: '#FFD700' }}>{weekSingMinutes} мин</Text>
      </Text>

      <View style={[vhStyles.toggleRow, { marginTop: 10 }]}>
        <View style={{ flex: 1 }}>
          <Text style={vhStyles.toggleLabel}>Чек осанки перед уроком</Text>
          <Text style={styles.smallText}>
            Первые 10 раз — обязательно, дальше кнопка «Я помню!»
          </Text>
        </View>
        <ToggleButton
          on={vh.postureEnabled}
          onPress={() => setField({ postureEnabled: !vh.postureEnabled })}
        />
      </View>

      <View style={vhStyles.toggleRow}>
        <View style={{ flex: 1 }}>
          <Text style={vhStyles.toggleLabel}>Разогрев и заминка</Text>
          <Text style={styles.smallText}>
            Короткие упражнения до и после пения
          </Text>
        </View>
        <ToggleButton
          on={vh.warmupEnabled}
          onPress={() => setField({ warmupEnabled: !vh.warmupEnabled })}
        />
      </View>

      <View style={vhStyles.actionsRow}>
        <TouchableOpacity
          style={vhStyles.actionBtn}
          onPress={() => router.push('/warmup' as any)}
        >
          <Text style={vhStyles.actionBtnText}>▶ Разогрев</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={vhStyles.actionBtn}
          onPress={() => router.push('/warmup?mode=cooldown' as any)}
        >
          <Text style={vhStyles.actionBtnText}>▶ Заминка</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={vhStyles.actionBtn}
          onPress={() => router.push('/posture-check' as any)}
        >
          <Text style={vhStyles.actionBtnText}>▶ Осанка</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function ToggleButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[vhStyles.toggle, on ? vhStyles.toggleOn : vhStyles.toggleOff]}
    >
      <View style={[vhStyles.toggleKnob, on && vhStyles.toggleKnobOn]} />
    </TouchableOpacity>
  );
}

const vhStyles = StyleSheet.create({
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  toggleLabel: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  toggle: {
    width: 46,
    height: 26,
    borderRadius: 13,
    padding: 3,
    justifyContent: 'center',
  },
  toggleOn: { backgroundColor: '#2ECC71' },
  toggleOff: { backgroundColor: '#444' },
  toggleKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFF',
  },
  toggleKnobOn: { alignSelf: 'flex-end' },
  resetBtn: {
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: '#0F1A2E',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    alignItems: 'center',
  },
  resetBtnText: { color: '#5DADE2', fontSize: 13, fontWeight: '700' },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  presetBtn: {
    flex: 1,
    backgroundColor: '#0F1A2E',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  presetBtnOn: {
    backgroundColor: '#1E3A2E',
    borderColor: '#2ECC71',
  },
  presetLabel: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  presetLabelOn: { color: '#2ECC71' },
  presetMins: {
    color: '#888',
    fontSize: 10,
    marginTop: 2,
  },
  weekText: {
    color: '#AAA',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
  },
  actionBtn: {
    flex: 1,
    backgroundColor: '#16213E',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#3498DB55',
  },
  actionBtnText: {
    color: '#3498DB',
    fontSize: 12,
    fontWeight: '700',
  },
});

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#1A1A2E',
    padding: 20,
    paddingTop: 56,
    gap: 14,
  },
  title: {
    color: '#FFF',
    fontSize: 24,
    fontWeight: 'bold',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statCard: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
  },
  statValue: { fontSize: 22, fontWeight: '800' },
  statLabel: { color: '#888', fontSize: 12, marginTop: 4 },
  panel: {
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
    gap: 8,
  },
  panelTitle: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  barChart: {
    flexDirection: 'row',
    height: 110,
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 4,
    paddingHorizontal: 4,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  barWrap: {
    height: 80,
    width: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    backgroundColor: '#3498DB',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    minHeight: 2,
  },
  barLabel: { color: '#666', fontSize: 10 },
  barValue: { color: '#3498DB', fontSize: 10, fontWeight: '700' },
  rangeText: {
    fontSize: 18,
    color: '#FFF',
    fontWeight: '700',
    textAlign: 'center',
    marginVertical: 6,
  },
  smallText: { color: '#888', fontSize: 12, textAlign: 'center' },
  noteStatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noteStatLabel: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
    width: 40,
  },
  noteStatBarOuter: {
    flex: 1,
    height: 8,
    backgroundColor: '#2A2A4A',
    borderRadius: 4,
    overflow: 'hidden',
  },
  noteStatBarInner: {
    height: '100%',
    borderRadius: 4,
  },
  noteStatValue: {
    color: '#AAA',
    fontSize: 11,
    width: 32,
    textAlign: 'right',
  },
  stickerWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  stickerEmoji: { fontSize: 24 },
  linkPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#16213E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  linkPanelEmoji: { fontSize: 28 },
  linkPanelTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  linkPanelHint: { color: '#888', fontSize: 12, marginTop: 2 },
  linkPanelChevron: { color: '#666', fontSize: 24 },
  dangerBtn: {
    backgroundColor: '#3A1F1F',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#E7445544',
  },
  dangerText: { color: '#E74C3C', fontSize: 13, fontWeight: '600' },
  lockContainer: {
    flex: 1,
    backgroundColor: '#1A1A2E',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 14,
  },
  lockEmoji: { fontSize: 60 },
  lockTitle: { color: '#FFF', fontSize: 22, fontWeight: '700' },
  lockHint: { color: '#AAA', fontSize: 14 },
  lockMath: { color: '#FFD700', fontSize: 36, fontWeight: '800', marginVertical: 10 },
  lockInput: {
    backgroundColor: '#16213E',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2A2A4A',
    color: '#FFF',
    fontSize: 22,
    fontWeight: '700',
    paddingHorizontal: 20,
    paddingVertical: 12,
    minWidth: 100,
    textAlign: 'center',
  },
  lockBtn: {
    backgroundColor: '#E94560',
    borderRadius: 50,
    paddingHorizontal: 32,
    paddingVertical: 12,
    marginTop: 8,
  },
  lockBtnText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
});

const adaptStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A4A',
  },
  originalNote: { color: '#E74C3C', fontSize: 16, fontWeight: '700', minWidth: 48 },
  arrow: { color: '#888', fontSize: 14 },
  newNote: { color: '#2ECC71', fontSize: 16, fontWeight: '700', minWidth: 48 },
  meta: { color: '#888', fontSize: 12 },
});

const ttsStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginTop: 6,
    backgroundColor: '#0F1A2E',
    borderWidth: 1,
    borderColor: '#2A2A4A',
  },
  rowActive: { borderColor: '#FFD700', backgroundColor: '#1E1A14' },
  name: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  meta: { color: '#888', fontSize: 11, marginTop: 2 },
  preview: { color: '#5DADE2', fontSize: 18, fontWeight: '800', paddingLeft: 8 },
});
