import { Pattern, type PatternProps } from './Pattern';

export { Pattern, type PatternProps } from './Pattern';
export type { PatternKind } from './geometry';

/** Named wrappers from the brief §3. Use <Pattern> to follow the active theme. */
export function OceanPattern(p: Omit<PatternProps, 'theme'>) {
  return <Pattern {...p} theme="ocean" />;
}

export function HeritagePattern(p: Omit<PatternProps, 'theme'>) {
  return <Pattern {...p} theme="heritage" />;
}
