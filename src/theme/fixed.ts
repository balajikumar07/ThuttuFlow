/**
 * Fixed colours that are part of the design but are NOT theme tokens.
 * They do not change with Day/Dark. These are the only hex values allowed
 * outside tokens.ts and chartPalettes.ts (see the ESLint rule).
 */
import type { Scheme, ThemeName } from './tokens';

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

/**
 * Screen W colours. The layout sits on a fixed photo, so these never change with Day/Dark.
 * Only the brand accents (emblem, quote mark, divider, "freedom") come from BRAND_LIGHT.
 */
export const WELCOME = {
  photoFallback: '#9FCB5A',
  ink: '#0F172A',
  sub: '#475569',
  white: '#FFFFFF',
  glassBg: 'rgba(255,255,255,.8)',
  glassBorder: 'rgba(255,255,255,.65)',
  glassShadow: '0 8px 24px rgba(15,23,42,.12)',
  /** Bottom fade: rgba(9,13,22, 0 → .55 at 40% → .85). */
  fade: { color: '#090D16', stops: [0, 0.55, 0.85] as const, mid: 0.4 },
  onFade: 'rgba(255,255,255,.9)',
  onFadeMuted: 'rgba(255,255,255,.8)',
  lockIcon: 'rgba(255,255,255,.85)',
  chevronBorder: 'rgba(255,255,255,.5)',
};

/** White text and glass on pattern art (hero, lock, theme preview). */
export const ON_PATTERN = {
  ink: '#FFFFFF',
  glassBg: 'rgba(255,255,255,.14)',
  glassBorder: 'rgba(255,255,255,.35)',
};

/** 1B theme cards: the three swatch dots per theme. */
export const THEME_SWATCHES: Record<ThemeName, readonly [string, string, string]> = {
  ocean: ['#002D37', '#186663', '#D2AF94'],
  heritage: ['#B8321E', '#E9962E', '#138E8A'],
};

/** `#RRGGBB` + alpha (0–1) → `rgba(...)`. Used for the design's `${b}55` chevron fill. */
export function withAlpha(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Shadow helper: tokens use 'none' in dark mode. */
export function shadowStyle(shadow: string): { boxShadow?: string } {
  return shadow === 'none' ? {} : { boxShadow: shadow };
}

export function navShadow(opacity: number): string {
  return `0 -12px 30px rgba(0,0,0,${opacity})`;
}

/** Home hero (on the pattern): Income / Spent figures and their glass boxes. */
export const HERO = {
  inc: '#8BEBC4',
  exp: '#FFC4BA',
  /** Borrowed hero: "Due this month" figure. */
  warn: '#FFD58A',
  glass: 'rgba(0,0,0,.26)',
  pill: 'rgba(0,0,0,.25)',
  shadow: '0 14px 28px rgba(0,0,0,.14)',
  badgeInk: '#FFFFFF',
};

/** Home "My cards": bank card gradient and ink per theme (mode-independent like card art). */
export const BANK_CARD: Record<ThemeName, { from: string; to: string; ink: string }> = {
  ocean: { from: '#186663', to: '#0B4A50', ink: '#EAF1F0' },
  heritage: { from: '#E9962E', to: '#C9711B', ink: '#2A120C' },
};

/** Second credit-card art (`cardArt({art:'grad'})`): gradient with rings and a bottom stripe. */
export const CARD_GRAD: Record<
  ThemeName,
  { from: string; to: string; ring: string; stripe: string; ink: string }
> = {
  ocean: { from: '#0E5A5E', to: '#022A33', ring: '#D2AF94', stripe: '#D2AF94', ink: '#EAF1F0' },
  heritage: { from: '#B8321E', to: '#6E1C10', ring: '#F2C14E', stripe: '#E9962E', ink: '#FFF4E8' },
};

/** "Under 80%" bar colour on Accounts (`teal()` in the design). */
export const LIMIT_OK: Record<ThemeName, Record<Scheme, string>> = {
  ocean: { day: '#186663', dark: '#3FB8B1' },
  heritage: { day: '#138E8A', dark: '#2FC2BC' },
};
