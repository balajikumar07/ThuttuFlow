import type { Scheme, ThemeName } from './tokens';

/** Category chart slots 0–6, copied from `CH` (day) and `CHD` (dark) in the design. */
export const CH: Record<ThemeName, readonly string[]> = {
  ocean: ['#186663', '#D2AF94', '#3FA7A1', '#8C7361', '#6FB6CC', '#E07A5F', '#A6B5B4'],
  heritage: ['#B8321E', '#E9962E', '#138E8A', '#7A2E1E', '#F2C14E', '#5FA88F', '#C46A8A'],
};

export const CHD: Record<ThemeName, readonly string[]> = {
  ocean: ['#3FB8B1', '#D2AF94', '#7FD3CC', '#B8977F', '#8FD0E3', '#F0947C', '#C4D1D0'],
  heritage: ['#E0563F', '#F0A94A', '#2FC2BC', '#B5533E', '#F5CF6A', '#77C3A8', '#DC8AA8'],
};

export const CHART_SLOTS = 7;

export function chartPalette(theme: ThemeName, scheme: Scheme): readonly string[] {
  return scheme === 'dark' ? CHD[theme] : CH[theme];
}

/** Colour for a category colour slot; wraps so any integer is safe. */
export function slotColor(palette: readonly string[], slot: number): string {
  const n = palette.length;
  const i = ((Math.trunc(slot) % n) + n) % n;
  return palette[i] as string;
}
