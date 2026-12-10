import type { TextStyle } from 'react-native';

/** Inter font files loaded in app/_layout.tsx. Android needs one family per weight. */
export const FONT = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

const tnum: TextStyle['fontVariant'] = ['tabular-nums'];

/** Type scale from the brief §3 and the design's .t-* classes (letter-spacing em → px). */
export const TYPE = {
  hero: {
    fontFamily: FONT.bold,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1.02,
    fontVariant: tnum,
  },
  title: { fontFamily: FONT.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.33 },
  section: { fontFamily: FONT.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.16 },
  bodyStrong: { fontFamily: FONT.medium, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: FONT.regular, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: FONT.medium, fontSize: 12, lineHeight: 16 },
  micro: { fontFamily: FONT.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.22 },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof TYPE;

export const TABULAR: TextStyle = { fontVariant: tnum };
