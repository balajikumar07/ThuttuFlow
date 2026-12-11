/** Phase 9a: the "Test the SMS reader" page. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/Toast';
import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { loadRows } from '@/db/queries/ledger';
import { setSetting } from '@/db/queries/settings';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import { buildTheme, ThemeProvider } from '@/theme';

import SmsTest from '../app/(tabs)/sms-test';
import { createTestSqlite } from './helpers/nodeExpoSqlite';

let mockDb: AppDb;
jest.mock('@/db/DbProvider', () => ({
  useDb: () => ({ db: mockDb, sqlite: {}, mode: 'dev-plain' }),
  useDbRestart: () => jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), replace: jest.fn(), push: jest.fn(), back: jest.fn() },
}));

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};
const wrap = (ui: ReactNode) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider override={buildTheme('ocean', 'day')}>
      <ToastProvider>{ui}</ToastProvider>
    </ThemeProvider>
  </SafeAreaProvider>
);

beforeEach(async () => {
  const { client } = createTestSqlite();
  mockDb = drizzle(client as never, { schema }) as unknown as AppDb;
  await migrate(mockDb, migrations);
  seedIfNeeded(mockDb, 1);
  mockDb.insert(schema.accounts).values({ type: 'bank', nickname: 'HDFC', last4: '4821', createdAt: 1 }).run();
});

it('reads a pasted sample and saves it once', async () => {
  await render(wrap(<SmsTest />));
  expect(screen.getByTestId('sms-tracking-off')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('sms-sample-hdfc-upi-sent'));
  await fireEvent.press(screen.getByTestId('sms-read'));
  expect(screen.getByText('Will be saved')).toBeTruthy();
  expect(screen.getByText('Debit · spending')).toBeTruthy();
  expect(screen.getByText('HDFC ••4821')).toBeTruthy();
  expect(screen.getByText('SWIGGY')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('sms-save'));
  await fireEvent.press(screen.getByTestId('sms-save'));
  const rows = loadRows(mockDb, { start: 0, end: Date.now() + 86_400_000 });
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ amount: 25_000, source: 'sms' });
});

it('explains why an OTP is skipped', async () => {
  setSetting(mockDb, 'activation_ts', 1);
  await render(wrap(<SmsTest />));
  expect(screen.queryByTestId('sms-tracking-off')).toBeNull();
  await fireEvent.press(screen.getByTestId('sms-sample-otp-hdfc-card'));
  await fireEvent.press(screen.getByTestId('sms-read'));
  expect(screen.getByTestId('sms-reason')).toHaveTextContent('OTP or security code · never saved');
  expect(screen.queryByTestId('sms-save')).toBeNull();
});
