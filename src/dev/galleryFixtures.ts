/** Sample data for the dev-only component gallery. Never shipped in release screens. */
import type { BadgeTone } from '@/components/Badge';
import type { IconName } from '@/components/iconNames';

export const SAMPLE = {
  money: { income: 8_450_000, spent: 1_984_000, cash: 34_950, transfer: 1_000_000, net: 6_466_000 },
  donut: [
    { value: 536_000, slot: 0 },
    { value: 415_000, slot: 1 },
    { value: 320_000, slot: 2 },
    { value: 298_000, slot: 3 },
    { value: 185_000, slot: 4 },
    { value: 150_000, slot: 5 },
    { value: 80_000, slot: 6 },
  ],
  donutTotal: 1_984_000,
  donutCaption: 'Spent in Dec',
  badges: [
    ['Auto', 'brand'],
    ['Manual', 'neutral'],
    ['Needs review', 'warn'],
    ['Recommended', 'inc'],
    ['Over limit', 'exp'],
    ['Transfer', 'xfer'],
  ] as [string, BadgeTone][],
  tiles: ['food', 'bolt', 'fuel', 'shop', 'cart', 'heart', 'film'] as IconName[],
  chips: { date: 'Date ↑', type: 'Type', account: 'Account', all: 'All', thisMonth: 'This month' },
  seg: [
    { value: 'bank', label: 'Bank account' },
    { value: 'card', label: 'Credit card' },
  ] as const,
  inputs: {
    nickname: 'Nickname',
    nicknameValue: 'Salary Bank',
    last4: 'Last 4 digits only',
    limit: 'Credit limit',
    limitError: 'Enter a credit limit',
  },
  buttons: {
    primary: 'Continue',
    secondary: 'Skip — use manual entry only',
    ghost: 'Use PIN instead',
    dashed: 'Add another',
    disabled: 'Disabled',
  },
  cardArt: { name: 'Coral Card', last4: '•••• 9012' },
  demoPin: '2580',
  toggleLabel: 'Biometric unlock',
} as const;
