// Фаза 4.1 README — каталог аватаров для членов семьи. Реальных фото не
// храним (приватность ребёнка + квота localStorage). Только эмодзи-«роли» —
// ребёнок выбирает картинку и сам подписывает именем («Бабушка», «Тётя Лена»).

export interface FamilyAvatar {
  id: string;
  emoji: string;
  // Подсказка для подписи (можно перепечатать).
  defaultLabel: string;
}

export const FAMILY_AVATARS: FamilyAvatar[] = [
  { id: 'mom',     emoji: '👩',   defaultLabel: 'Мама' },
  { id: 'dad',     emoji: '👨',   defaultLabel: 'Папа' },
  { id: 'grandma', emoji: '👵',   defaultLabel: 'Бабушка' },
  { id: 'grandpa', emoji: '👴',   defaultLabel: 'Дедушка' },
  { id: 'aunt',    emoji: '🧕',   defaultLabel: 'Тётя' },
  { id: 'uncle',   emoji: '🧔',   defaultLabel: 'Дядя' },
  { id: 'sister',  emoji: '👧',   defaultLabel: 'Сестра' },
  { id: 'brother', emoji: '👦',   defaultLabel: 'Брат' },
  { id: 'hero',    emoji: '🦸',   defaultLabel: 'Супер-друг' },
  { id: 'cat',     emoji: '🐱',   defaultLabel: 'Котик' },
];

export function getAvatar(id: string): FamilyAvatar | undefined {
  return FAMILY_AVATARS.find(a => a.id === id);
}
