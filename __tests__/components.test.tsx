import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  AmountKeypad,
  AppText,
  Badge,
  Button,
  Card,
  Chip,
  Donut,
  Input,
  Keypad,
  Money,
  Pattern,
  PinDots,
  ProgressBar,
  Segmented,
  TabBar,
  Tile,
  Toggle,
} from '@/components';
import { copy } from '@/copy';
import { MASK } from '@/domain/money';
import { SCHEMES, THEMES, ThemeProvider, TK, type Scheme, type ThemeName } from '@/theme';

const metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function wrap(ui: ReactElement, name: ThemeName = 'ocean', scheme: Scheme = 'day', masked = false) {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider override={{ name, scheme, masked }}>{ui}</ThemeProvider>
    </SafeAreaProvider>,
  );
}

function styleOf(node: { props: { style?: unknown } }) {
  const flat = (s: unknown): Record<string, unknown> =>
    Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : ((s as Record<string, unknown>) ?? {});
  return flat(node.props.style);
}

describe('<Money>', () => {
  it('formats paise with the kind sign and colour', async () => {
    await wrap(
      <>
        <Money paise={34950} kind="exp" testID="exp" />
        <Money paise={200000} kind="inc" testID="inc" />
        <Money paise={12450000} testID="neutral" />
      </>,
    );
    expect(screen.getByTestId('exp')).toHaveTextContent('−₹349.50');
    expect(styleOf(screen.getByTestId('exp')).color).toBe(TK.ocean.day.exp);
    expect(screen.getByTestId('inc')).toHaveTextContent('+₹2,000');
    expect(styleOf(screen.getByTestId('inc')).color).toBe(TK.ocean.day.inc);
    expect(screen.getByTestId('neutral')).toHaveTextContent('₹1,24,500');
  });

  it('shows transfers with no sign, neutral colour and the ⇄ label', async () => {
    await wrap(<Money paise={1000000} kind="xfer" testID="x" />, 'heritage', 'dark');
    expect(screen.getByTestId('x')).toHaveTextContent('₹10,000');
    expect(styleOf(screen.getByTestId('x')).color).toBe(TK.heritage.dark.xfer);
    expect(screen.getByLabelText(`${copy.money.transferA11y} ₹10,000`)).toBeTruthy();
  });

  it.each(THEMES.flatMap((n) => SCHEMES.map((s) => [n, s] as const)))(
    'masks every amount in %s/%s',
    async (name, scheme) => {
      await wrap(
        <>
          <Money paise={34950} kind="exp" testID="a" />
          <Money paise={1000000} kind="xfer" testID="b" />
          <Donut segments={[{ value: 100, slot: 0 }]} total={19840_00} caption="Spent" />
        </>,
        name,
        scheme,
        true,
      );
      expect(screen.getByTestId('a')).toHaveTextContent(MASK);
      expect(screen.getByTestId('b')).toHaveTextContent(MASK);
      expect(screen.getAllByText(MASK)).toHaveLength(3);
      expect(screen.queryByText(/349|10,000|19,840/)).toBeNull();
      expect(styleOf(screen.getByTestId('a')).color).toBe(TK[name][scheme].sub);
    },
  );
});

describe('every shared component renders in all four looks', () => {
  it.each(THEMES.flatMap((n) => SCHEMES.map((s) => [n, s] as const)))(
    '%s/%s',
    async (name, scheme) => {
      await wrap(
        <>
          <Card>
            <AppText variant="title">Title</AppText>
          </Card>
          <Button label="Continue" />
          <Button label="Skip" variant="secondary" icon="pencil" />
          <Button label="Ghost" variant="ghost" />
          <Chip label="Date ↑" on caret />
          <Segmented
            items={[
              { value: 'a', label: 'Bank account' },
              { value: 'b', label: 'Credit card' },
            ]}
            value="a"
          />
          <Toggle value accessibilityLabel="Biometric" />
          <Tile icon="food" />
          <Badge label="Auto" tone="brand" />
          <Input label="Nickname" help={copy.input.lastFourHelp} />
          <PinDots filled={2} />
          <Keypad onKey={() => {}} biometric />
          <AmountKeypad onKey={() => {}} />
          <ProgressBar value={0.85} tone="warn" />
          <Donut segments={[]} total={0} caption="Spent in Dec" />
          <Pattern kind="hero" />
          <TabBar active="home" inline />
        </>,
        name,
        scheme,
      );
      expect(screen.getByText('Continue')).toBeTruthy();
      expect(screen.getByText(copy.nav.ledger)).toBeTruthy();
      const primary = screen.getByRole('button', { name: 'Continue' });
      expect(styleOf(primary).backgroundColor).toBe(TK[name][scheme].brand);
    },
  );
});

describe('interactions', () => {
  it('Toggle reports the flipped value', async () => {
    const onChange = jest.fn();
    await wrap(<Toggle value={false} onChange={onChange} accessibilityLabel="Hide amounts" />);
    await fireEvent.press(screen.getByRole('switch', { name: 'Hide amounts' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('a disabled Button does not fire', async () => {
    const onPress = jest.fn();
    await wrap(<Button label="Save" disabled onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('PIN keypad sends digits, delete and biometric keys', async () => {
    const onKey = jest.fn();
    await wrap(<Keypad onKey={onKey} biometric />);
    await fireEvent.press(screen.getByTestId('pin-2'));
    await fireEvent.press(screen.getByTestId('pin-0'));
    await fireEvent.press(screen.getByTestId('pin-del'));
    await fireEvent.press(screen.getByTestId('pin-bio'));
    expect(onKey.mock.calls.map((c) => c[0])).toEqual(['2', '0', 'del', 'bio']);
  });

  it('Amount keypad sends keys', async () => {
    const onKey = jest.fn();
    await wrap(<AmountKeypad onKey={onKey} />);
    await fireEvent.press(screen.getByTestId('ak-.'));
    await fireEvent.press(screen.getByTestId('ak-5'));
    expect(onKey.mock.calls.map((c) => c[0])).toEqual(['.', '5']);
  });

  it('Input shows the error instead of the help line', async () => {
    await wrap(<Input label="Credit limit" help="help text" error="Enter a credit limit" />);
    expect(screen.getByText('Enter a credit limit')).toBeTruthy();
    expect(screen.queryByText('help text')).toBeNull();
  });

  it('Segmented and TabBar report selection', async () => {
    const onSeg = jest.fn();
    const onTab = jest.fn();
    const onAdd = jest.fn();
    await wrap(
      <>
        <Segmented
          items={[
            { value: 'bank', label: 'Bank account' },
            { value: 'card', label: 'Credit card' },
          ]}
          value="bank"
          onChange={onSeg}
        />
        <TabBar active="home" onTab={onTab} onAdd={onAdd} inline />
      </>,
    );
    await fireEvent.press(screen.getByText('Credit card'));
    await fireEvent.press(screen.getByTestId('tab-borrowed'));
    await fireEvent.press(screen.getByRole('button', { name: copy.nav.add }));
    expect(onSeg).toHaveBeenCalledWith('card');
    expect(onTab).toHaveBeenCalledWith('borrowed');
    expect(onAdd).toHaveBeenCalled();
  });
});
