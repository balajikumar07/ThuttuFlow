/** 8 pt grid; screen padding 16. Radii from the brief §3. */
export const SPACE = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32 } as const;
export const SCREEN_PAD = 16;

export const RADIUS = {
  card: 18,
  sheet: 24,
  button: 14,
  input: 12,
  tile: 12,
  badge: 7,
  cardArt: 20,
  pill: 999,
} as const;

/** Minimum touch target (Phase 10 accessibility rule, applied from the start). */
export const HIT = 44;
