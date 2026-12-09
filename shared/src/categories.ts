export const ITEM_CATEGORIES = [
  'ELECTRONICS',
  'WALLET_AND_CARDS',
  'KEYS_AND_ACCESS',
  'BAGS_AND_LUGGAGE',
  'JEWELLERY_AND_WATCHES',
  'DOCUMENTS_AND_IDS',
  'EYEWEAR',
  'CLOTHING_AND_ACCESSORIES',
  'BOOKS_AND_STATIONERY',
  'SPORTS_AND_PERSONAL',
  'OTHER'
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const ITEM_CATEGORY_LABELS: Record<ItemCategory, string> = {
  ELECTRONICS: 'Electronics & Gadgets',
  WALLET_AND_CARDS: 'Wallets, Purses & Cards',
  KEYS_AND_ACCESS: 'Keys & Access Badges',
  BAGS_AND_LUGGAGE: 'Bags, Backpacks & Luggage',
  JEWELLERY_AND_WATCHES: 'Jewellery & Watches',
  DOCUMENTS_AND_IDS: 'Documents & IDs',
  EYEWEAR: 'Eyewear & Sunglasses',
  CLOTHING_AND_ACCESSORIES: 'Clothing & Accessories',
  BOOKS_AND_STATIONERY: 'Books & Stationery',
  SPORTS_AND_PERSONAL: 'Sports & Personal Gear',
  OTHER: 'Other Items'
};
