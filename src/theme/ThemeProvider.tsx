import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useUiStore } from '@/state/uiStore';

import { chartPalette } from './chartPalettes';
import { BRAND_LIGHT } from './fixed';
import { resolveScheme, TK, type Scheme, type ThemeName, type Tokens } from './tokens';

export interface Theme {
  name: ThemeName;
  scheme: Scheme;
  c: Tokens;
  chart: readonly string[];
  brandLight: string;
  /** Global privacy mask (can be forced by a provider override, e.g. in the gallery). */
  masked: boolean;
}

export function buildTheme(name: ThemeName, scheme: Scheme, masked = false): Theme {
  return {
    name,
    scheme,
    c: TK[name][scheme],
    chart: chartPalette(name, scheme),
    brandLight: BRAND_LIGHT[name],
    masked,
  };
}

const ThemeContext = createContext<Theme | null>(null);

interface Props {
  children: ReactNode;
  /** Force a theme/scheme/mask, ignoring the store (gallery and tests). */
  override?: { name: ThemeName; scheme: Scheme; masked?: boolean };
}

export function ThemeProvider({ children, override }: Props) {
  const system = useColorScheme();
  const name = useUiStore((s) => s.theme);
  const mode = useUiStore((s) => s.mode);
  const masked = useUiStore((s) => s.masked);

  const value = useMemo(() => {
    if (override) return buildTheme(override.name, override.scheme, override.masked ?? masked);
    return buildTheme(name, resolveScheme(mode, system), masked);
  }, [override, name, mode, system, masked]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('useTheme() must be used inside <ThemeProvider>');
  return t;
}
