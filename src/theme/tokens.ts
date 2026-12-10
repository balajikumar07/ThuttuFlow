/**
 * Theme tokens, copied exactly from `TK` in design/thuttuflow-screens.html.
 * Same names in all four sets (theme × mode). Components read them through useTheme().
 */
export type ThemeName = 'ocean' | 'heritage';
export type Scheme = 'day' | 'dark';
export type ModeSetting = Scheme | 'system';

export interface Tokens {
  canvas: string;
  surface: string;
  subtle: string;
  border: string;
  strong: string;
  ink: string;
  sub: string;
  muted: string;
  brand: string;
  onBrand: string;
  brandSoft: string;
  link: string;
  inc: string;
  incSoft: string;
  exp: string;
  expSoft: string;
  warn: string;
  warnSoft: string;
  xfer: string;
  xferSoft: string;
  insBg: string;
  insInk: string;
  insAc: string;
  /** CSS box-shadow string, or 'none'. React Native 0.76+ understands it as `boxShadow`. */
  shadow: string;
  /** Opacity of the bottom-nav shadow. */
  navSh: number;
}

export type ColorToken = Exclude<keyof Tokens, 'shadow' | 'navSh'>;

export const TK: Record<ThemeName, Record<Scheme, Tokens>> = {
  ocean: {
    day: {
      canvas: '#F5F8F8',
      surface: '#FFFFFF',
      subtle: '#EEF4F4',
      border: '#DDE7E7',
      strong: '#C3D3D3',
      ink: '#022A33',
      sub: '#4E6669',
      muted: '#6B7F82',
      brand: '#186663',
      onBrand: '#FFFFFF',
      brandSoft: '#E2F0EF',
      link: '#186663',
      inc: '#1F7A55',
      incSoft: '#E6F4ED',
      exp: '#C0352A',
      expSoft: '#FCECEA',
      warn: '#B45309',
      warnSoft: '#FFF5E3',
      xfer: '#4E6669',
      xferSoft: '#EEF4F4',
      insBg: '#022A33',
      insInk: '#EAF1F0',
      insAc: '#D2AF94',
      shadow: '0 1px 3px rgba(2,42,51,.07)',
      navSh: 0.06,
    },
    dark: {
      canvas: '#01222A',
      surface: '#063540',
      subtle: '#0B3F4A',
      border: '#0F4855',
      strong: '#1B5C69',
      ink: '#EAF1F0',
      sub: '#A6B5B4',
      muted: '#86999A',
      brand: '#D2AF94',
      onBrand: '#002D37',
      brandSoft: '#173F43',
      link: '#D2AF94',
      inc: '#5ED6A6',
      incSoft: '#0B3A33',
      exp: '#FF8F80',
      expSoft: '#3A2024',
      warn: '#FBBF24',
      warnSoft: '#33300F',
      xfer: '#A6B5B4',
      xferSoft: '#0B3F4A',
      insBg: '#0B4A50',
      insInk: '#EAF1F0',
      insAc: '#D2AF94',
      shadow: 'none',
      navSh: 0.3,
    },
  },
  heritage: {
    day: {
      canvas: '#FAF9F7',
      surface: '#FFFFFF',
      subtle: '#F4F1EE',
      border: '#ECE8E3',
      strong: '#D8CFC7',
      ink: '#24120D',
      sub: '#6F5E57',
      muted: '#8A7A72',
      brand: '#138E8A',
      onBrand: '#FFFFFF',
      brandSoft: '#E1F3F2',
      link: '#0F7C78',
      inc: '#1F7A55',
      incSoft: '#E6F4ED',
      exp: '#C0352A',
      expSoft: '#FCECEA',
      warn: '#B45309',
      warnSoft: '#FFF5E3',
      xfer: '#6F5E57',
      xferSoft: '#F4F1EE',
      insBg: '#24120D',
      insInk: '#F7EBDD',
      insAc: '#F2C14E',
      shadow: '0 1px 3px rgba(36,18,13,.07)',
      navSh: 0.06,
    },
    dark: {
      canvas: '#110B09',
      surface: '#1C1411',
      subtle: '#271C18',
      border: '#2E221D',
      strong: '#45352D',
      ink: '#F5ECE4',
      sub: '#B3A198',
      muted: '#94837A',
      brand: '#1FB3AD',
      onBrand: '#05211F',
      brandSoft: '#0F2F2D',
      link: '#3CC9C2',
      inc: '#4FD6A0',
      incSoft: '#0E2A20',
      exp: '#FF8A7A',
      expSoft: '#3A1C18',
      warn: '#FBBF24',
      warnSoft: '#33280F',
      xfer: '#B3A198',
      xferSoft: '#271C18',
      insBg: '#2A1C17',
      insInk: '#F5ECE4',
      insAc: '#F2C14E',
      shadow: 'none',
      navSh: 0.35,
    },
  },
};

export const THEMES: readonly ThemeName[] = ['ocean', 'heritage'];
export const SCHEMES: readonly Scheme[] = ['day', 'dark'];

/** Resolve the stored mode setting to the scheme actually shown. */
export function resolveScheme(
  mode: ModeSetting,
  system: 'light' | 'dark' | null | undefined,
): Scheme {
  if (mode === 'system') return system === 'dark' ? 'dark' : 'day';
  return mode;
}
