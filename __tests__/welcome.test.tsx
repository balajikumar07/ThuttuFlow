import { fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import Welcome from '../app/welcome';
import { DEFAULT_SETTINGS } from '@/db/settingsKeys';
import { entryRoute, isSwipeUp, SWIPE_DISTANCE, SWIPE_VELOCITY } from '@/navigation/entry';
import { buildTheme, ThemeProvider, withAlpha } from '@/theme';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ router: { replace: (...a: unknown[]) => mockReplace(...a) } }));
jest.mock('expo-navigation-bar', () => ({ NavigationBar: () => null }));

describe('entry route', () => {
  it('shows Welcome until onboarding is started', () => {
    expect(DEFAULT_SETTINGS.onboarded).toBe(false);
    expect(DEFAULT_SETTINGS.onboarding_step).toBe(1);
    expect(entryRoute({ onboarded: false, onboarding_step: 1 })).toBe('/welcome');
  });
  it('resumes at the same onboarding page after a restart', () => {
    expect(entryRoute({ onboarded: false, onboarding_step: 2 })).toBe('/onboarding/security');
    expect(entryRoute({ onboarded: false, onboarding_step: 3 })).toBe('/onboarding/accounts');
    expect(entryRoute({ onboarded: false, onboarding_step: 4 })).toBe('/onboarding/tracking');
  });
  it('never shows Welcome or onboarding again once finished', () => {
    expect(entryRoute({ onboarded: true, onboarding_step: 1 })).toBe('/start');
    expect(entryRoute({ onboarded: true, onboarding_step: 3 })).toBe('/start');
  });
});

describe('swipe up', () => {
  it('counts a long upward drag', () => {
    expect(isSwipeUp(-SWIPE_DISTANCE, 0)).toBe(true);
    expect(isSwipeUp(-200, 0)).toBe(true);
  });
  it('counts a short fast upward flick', () => {
    expect(isSwipeUp(-20, -SWIPE_VELOCITY)).toBe(true);
  });
  it('ignores downward, tiny and slow-short moves', () => {
    expect(isSwipeUp(120, 900)).toBe(false);
    expect(isSwipeUp(-5, -2000)).toBe(false);
    expect(isSwipeUp(-30, -100)).toBe(false);
  });
});

describe('withAlpha', () => {
  it('turns the design `${b}55` into rgba', () => {
    expect(withAlpha('#186663', 0x55 / 255)).toBe(`rgba(24,102,99,${0x55 / 255})`);
    expect(withAlpha('#FFFFFF', 0.5)).toBe('rgba(255,255,255,0.5)');
  });
});

describe('Welcome screen', () => {
  const metrics = {
    frame: { x: 0, y: 0, width: 360, height: 640 },
    insets: { top: 24, left: 0, right: 0, bottom: 16 },
  };
  async function renderIn(theme: 'ocean' | 'heritage') {
    await render(
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={metrics}>
          <ThemeProvider override={buildTheme(theme, 'day', false)}>
            <Welcome />
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>,
    );
  }

  beforeEach(() => mockReplace.mockClear());

  it('shows the design copy', async () => {
    await renderIn('ocean');
    expect(screen.getByText('Remember that.')).toBeTruthy();
    expect(screen.getByText('Swipe up to start')).toBeTruthy();
    expect(screen.getByText('100% On-Device • Zero Cloud')).toBeTruthy();
    expect(screen.getByText('Track every rupee — privately, on your phone.')).toBeTruthy();
    expect(screen.getByText('freedom')).toBeTruthy();
  });

  it('sizes the photo to the screen, not to the image file', async () => {
    await renderIn('ocean');
    const img = screen.getByTestId('welcome-photo');
    expect(img.props.style).toEqual(
      expect.objectContaining({ position: 'absolute', width: '100%', height: '100%' }),
    );
    expect(img.props.resizeMode).toBe('cover');
  });

  it('colours "freedom" with the theme brand colour', async () => {
    await renderIn('heritage');
    const word = screen.getByText('freedom');
    expect(word.props.style).toEqual(expect.objectContaining({ color: '#138E8A' }));
  });

  it('tapping the start area moves on once, even if tapped twice', async () => {
    await renderIn('ocean');
    await fireEvent.press(screen.getByTestId('welcome-start'));
    await fireEvent.press(screen.getByTestId('welcome-start'));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/onboarding/privacy');
  });
});
