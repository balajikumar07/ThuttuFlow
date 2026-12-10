/**
 * Fixed colours that are part of the design but are NOT theme tokens.
 * They do not change with Day/Dark. These are the only hex values allowed
 * outside tokens.ts and chartPalettes.ts (see the ESLint rule).
 */
import type { ThemeName } from './tokens';

/** Brand-on-light used on Screen W (image + white glass). From `BRAND_LIGHT`. */
export const BRAND_LIGHT: Record<ThemeName, string> = { ocean: '#186663', heritage: '#138E8A' };

/** Toast pill (`.toast` in the design). */
export const TOAST = {
  bg: '#0B1418',
  ink: '#FFFFFF',
  icon: '#5ED6A6',
  shadow: '0 10px 30px rgba(0,0,0,.3)',
};

/** Sheet backdrop (`.scrim`). */
export const SCRIM = 'rgba(1,10,14,.5)';
export const SHEET_SHADOW = '0 -12px 40px rgba(0,0,0,.25)';
export const FAB_SHADOW = '0 10px 22px rgba(0,0,0,.22)';
export const CARD_ART_SHADOW = '0 12px 24px rgba(0,0,0,.18)';

/** Text colour on top of the card-art pattern (`.cc`). */
export const CARD_ART_INK: Record<ThemeName, string> = { ocean: '#2A1D14', heritage: '#FFFFFF' };

/** EMV chip gradient on card art. */
export const EMV = { from: '#F3DFA2', mid: '#C9A14A', to: '#F1D98F', edge: 'rgba(0,0,0,.15)' };

/** Pattern art, from oceanPat / heritagePat. Mode-independent. */
export const OCEAN_PAT = {
  cardFrom: '#DDBFA6',
  cardTo: '#8C7361',
  white: '#FFFFFF',
  seaStops: ['#1E7A74', '#0B4A50', '#002D37'] as const,
  sandFrom: '#D2AF94',
  sandTo: '#EAD7C4',
  ripple: '#9FD8D2',
};

export const HERITAGE_PAT = {
  cardFrom: '#16A19C',
  cardTo: '#0B6461',
  gold: '#F2C14E',
  red: '#C43A1F',
  maroon: '#5A1A12',
  deep: '#7A1E10',
  bands: ['#B8321E', '#E9962E', '#138E8A', '#C43A1F'] as const,
  shade: '#3A0F08',
  shadeLock: '#2A0D07',
};

/** Shadow helper: tokens use 'none' in dark mode. */
export function shadowStyle(shadow: string): { boxShadow?: string } {
  return shadow === 'none' ? {} : { boxShadow: shadow };
}

export function navShadow(opacity: number): string {
  return `0 -12px 30px rgba(0,0,0,${opacity})`;
}
