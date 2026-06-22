// Фаза 5.3 README — каталог магазина для маскота. Без графики: каждый
// предмет — emoji, которое накладывается слоем на маскота абсолютно.
// position задаёт куда именно прикрепить (top — над головой, right — справа и т.д.).

export type ShopCategory = 'hat' | 'accessory' | 'badge';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  emoji: string;
  name: string;
  price: number;
  // Размер слоя относительно размера маскота: 0.4 = 40% от size маскота.
  scale: number;
  // Смещение относительно центра в долях size маскота. (-0.5, -0.5) = верхний левый угол.
  offsetX: number;
  offsetY: number;
}

export const SHOP_ITEMS: ShopItem[] = [
  // Шляпы
  { id: 'hat-top',     category: 'hat',       emoji: '🎩', name: 'Цилиндр',         price: 10, scale: 0.55, offsetX: 0,    offsetY: -0.55 },
  { id: 'hat-crown',   category: 'hat',       emoji: '👑', name: 'Корона',          price: 25, scale: 0.55, offsetX: 0,    offsetY: -0.55 },
  { id: 'hat-graduate',category: 'hat',       emoji: '🎓', name: 'Кепка студента',  price: 15, scale: 0.55, offsetX: 0,    offsetY: -0.55 },
  { id: 'hat-pirate',  category: 'hat',       emoji: '🏴‍☠️', name: 'Пиратская',     price: 20, scale: 0.6,  offsetX: 0,    offsetY: -0.55 },
  { id: 'hat-santa',   category: 'hat',       emoji: '🎅', name: 'Шапка Санты',     price: 15, scale: 0.55, offsetX: 0,    offsetY: -0.55 },
  { id: 'hat-flower',  category: 'hat',       emoji: '🌸', name: 'Цветок',          price: 8,  scale: 0.4,  offsetX: 0.3,  offsetY: -0.45 },
  // Жанровые шляпы (Фаза 3.2) — выдаются бесплатно при заходе в свой «мир».
  { id: 'hat-pop',     category: 'hat',       emoji: '🕶',  name: 'Очки поп-звезды', price: 0,  scale: 0.45, offsetX: 0,    offsetY: -0.15 },
  { id: 'hat-jazz',    category: 'hat',       emoji: '🎷', name: 'Шляпа джазмена',  price: 0,  scale: 0.55, offsetX: 0,    offsetY: -0.55 },
  { id: 'hat-folk',    category: 'hat',       emoji: '🌾', name: 'Венок народный',  price: 0,  scale: 0.5,  offsetX: 0,    offsetY: -0.55 },
  { id: 'hat-classic', category: 'hat',       emoji: '🎼', name: 'Венок маэстро',   price: 0,  scale: 0.5,  offsetX: 0,    offsetY: -0.55 },

  // Аксессуары — справа от маскота
  { id: 'acc-mic',     category: 'accessory', emoji: '🎤', name: 'Микрофон',        price: 10, scale: 0.5,  offsetX: 0.55, offsetY: 0.05 },
  { id: 'acc-guitar',  category: 'accessory', emoji: '🎸', name: 'Гитара',          price: 20, scale: 0.55, offsetX: 0.55, offsetY: 0.05 },
  { id: 'acc-drum',    category: 'accessory', emoji: '🥁', name: 'Барабан',         price: 18, scale: 0.5,  offsetX: 0.55, offsetY: 0.1  },
  { id: 'acc-star',    category: 'accessory', emoji: '⭐', name: 'Звёздочка',       price: 5,  scale: 0.35, offsetX: 0.55, offsetY: -0.3 },
  { id: 'acc-diamond', category: 'accessory', emoji: '💎', name: 'Бриллиант',       price: 30, scale: 0.35, offsetX: 0.55, offsetY: -0.3 },

  // Бейджи — слева от маскота
  { id: 'bdg-note',    category: 'badge',     emoji: '🎵', name: 'Нотка',           price: 5,  scale: 0.35, offsetX: -0.55, offsetY: 0    },
  { id: 'bdg-notes',   category: 'badge',     emoji: '🎶', name: 'Нотки',           price: 8,  scale: 0.4,  offsetX: -0.55, offsetY: 0    },
  { id: 'bdg-music',   category: 'badge',     emoji: '🎼', name: 'Нотный стан',     price: 12, scale: 0.4,  offsetX: -0.55, offsetY: 0    },
  { id: 'bdg-heart',   category: 'badge',     emoji: '❤️', name: 'Сердечко',        price: 10, scale: 0.35, offsetX: -0.55, offsetY: -0.2 },
];

export function getShopItem(id: string | null): ShopItem | undefined {
  if (!id) return undefined;
  return SHOP_ITEMS.find(i => i.id === id);
}

export const CATEGORY_LABELS: Record<ShopCategory, string> = {
  hat: 'Шляпы',
  accessory: 'Аксессуары',
  badge: 'Значки',
};

export const CATEGORY_EMOJI: Record<ShopCategory, string> = {
  hat: '🎩',
  accessory: '🎤',
  badge: '🎵',
};
