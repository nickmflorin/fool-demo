import { money, quantity } from '@larder/units';
import type { PantryItem } from '@larder/pantry';
import { pantryItem } from '@larder/pantry';

export const SeedItems: readonly PantryItem[] = [
  pantryItem({
    caseSize: 10,
    id: 'flour',
    name: 'Plain flour',
    stock: quantity(2.5, 'kg'),
    threshold: quantity(1, 'kg'),
    unitPrice: money(180, 'USD'),
  }),
  pantryItem({
    caseSize: 6,
    id: 'rice',
    name: 'Brown rice',
    stock: quantity(800, 'g'),
    threshold: quantity(1, 'kg'),
    unitPrice: money(320, 'USD'),
  }),
  pantryItem({
    caseSize: 4,
    id: 'olive-oil',
    name: 'Olive oil',
    stock: quantity(1.5, 'l'),
    threshold: quantity(500, 'ml'),
    unitPrice: money(1250, 'USD'),
  }),
  pantryItem({
    caseSize: 12,
    expiresOn: '2026-12-20',
    id: 'eggs',
    name: 'Eggs',
    stock: quantity(4, 'count'),
    threshold: quantity(6, 'count'),
    unitPrice: money(45, 'USD'),
  }),
  pantryItem({
    caseSize: 8,
    expiresOn: '2026-12-14',
    id: 'milk',
    name: 'Whole milk',
    stock: quantity(2, 'l'),
    threshold: quantity(1, 'l'),
    unitPrice: money(130, 'USD'),
  }),
  pantryItem({
    caseSize: 10,
    id: 'sugar',
    name: 'Caster sugar',
    stock: quantity(1.2, 'kg'),
    threshold: quantity(500, 'g'),
    unitPrice: money(210, 'USD'),
  }),
  pantryItem({
    caseSize: 24,
    expiresOn: '2027-06-30',
    id: 'tomatoes',
    name: 'Tinned tomatoes',
    stock: quantity(3, 'count'),
    threshold: quantity(4, 'count'),
    unitPrice: money(95, 'USD'),
  }),
  pantryItem({
    caseSize: 6,
    expiresOn: '2027-03-01',
    id: 'coffee',
    name: 'Ground coffee',
    stock: quantity(750, 'g'),
    threshold: quantity(250, 'g'),
    unitPrice: money(890, 'USD'),
  }),
];
