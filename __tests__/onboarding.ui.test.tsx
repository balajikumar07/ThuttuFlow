import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CardArt } from '@/components/CardArt';
import { ObScreen } from '@/components/onboarding/ObScreen';
import { PinSetupBody } from '@/components/PinSetupSheet';
import { buildTheme, ThemeProvider } from '@/theme';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};
const wrap = (ui: ReactNode) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider override={buildTheme('ocean', 'day', false)}>{ui}</ThemeProvider>
  </SafeAreaProvider>
);

async function type(digits: string) {
  for (const d of digits) await fireEvent.press(screen.getByTestId(`pin-${d}`));
}

describe('PIN setup sheet', () => {
  it('enter, confirm, done', async () => {
    const onDone = jest.fn();
    await render(wrap(<PinSetupBody onClose={jest.fn()} onDone={onDone} />));
    expect(screen.getByText('Create your 4-digit PIN')).toBeTruthy();
    expect(screen.getByText('Not 0000 or 1234')).toBeTruthy();
    await type('2580');
    expect(screen.getByText('Confirm your PIN')).toBeTruthy();
    await type('2580');
    expect(onDone).toHaveBeenCalledWith('2580');
    expect(screen.getByTestId('pin-saving')).toBeTruthy();
  });

  it('shows the weak-PIN message and blocks the confirm step', async () => {
    const onDone = jest.fn();
    await render(wrap(<PinSetupBody onClose={jest.fn()} onDone={onDone} />));
    await type('1234');
    expect(screen.getByText('1234 is too easy to guess. Try another.')).toBeTruthy();
    expect(screen.getByText('Create your 4-digit PIN')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('shows the mismatch message and starts again', async () => {
    const onDone = jest.fn();
    await render(wrap(<PinSetupBody onClose={jest.fn()} onDone={onDone} />));
    await type('25802581');
    expect(screen.getByText('PINs don’t match. Enter your new PIN again.')).toBeTruthy();
    await type('3691');
    expect(screen.getByText('Confirm your PIN')).toBeTruthy();
    await type('3691');
    expect(onDone).toHaveBeenCalledWith('3691');
  });
});

describe('Sheet (React Native Modal)', () => {
  it('shows its content when open and closes from the scrim', async () => {
    const onClose = jest.fn();
    const { Sheet } = jest.requireActual<typeof import('@/components/Sheet')>('@/components/Sheet');
    const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
    await render(
      wrap(
        <Sheet open onClose={onClose}>
          <Text>inside</Text>
        </Sheet>,
      ),
    );
    expect(screen.getByText('inside')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sheet-scrim'));
    expect(onClose).toHaveBeenCalled();
  });

  it('renders nothing while closed', async () => {
    const { Sheet } = jest.requireActual<typeof import('@/components/Sheet')>('@/components/Sheet');
    const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
    await render(
      wrap(
        <Sheet open={false} onClose={jest.fn()}>
          <Text>hidden</Text>
        </Sheet>,
      ),
    );
    expect(screen.queryByText('hidden')).toBeNull();
  });
});

describe('onboarding frame', () => {
  it('shows "n of 4" and back only after the first page', async () => {
    const onBack = jest.fn();
    await render(wrap(<ObScreen step={2} onBack={onBack} title="T" body="B" footer={null} />));
    expect(screen.getByText('2 of 4')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ob-back'));
    expect(onBack).toHaveBeenCalled();
  });

  it('page 1 has no back button', async () => {
    await render(wrap(<ObScreen step={1} title="T" body="B" footer={null} />));
    expect(screen.getByText('1 of 4')).toBeTruthy();
    expect(screen.queryByTestId('ob-back')).toBeNull();
  });
});

describe('card art preview', () => {
  it('shows the nickname and masked digits, with a cursor until 4 digits', async () => {
    await render(wrap(<CardArt nickname="Coral Card" last4="901" testID="art" />));
    expect(screen.getByText('Coral Card')).toBeTruthy();
    expect(screen.getByTestId('art').props.accessibilityLabel).toBe('Coral Card •••• 901');
    expect(screen.getByText('_')).toBeTruthy();
  });
});
