/**
 * Pattern geometry ported 1:1 from oceanPat / heritagePat in design/thuttuflow-screens.html.
 * Pure functions (no React) so they can be unit-tested. Colours live in src/theme/fixed.ts.
 */
export type PatternKind = 'hero' | 'card' | 'lock';

const f1 = (n: number) => n.toFixed(1);

/* ------------------------------- Ocean -------------------------------- */

/** Card variant: six soft white curves across a sand gradient. */
export function oceanCardCurves(w: number, h: number): { d: string; opacity: number }[] {
  return [0, 1, 2, 3, 4, 5].map((k) => ({
    d: `M-10 ${h * 0.42 + k * 14} C ${w * 0.3} ${h * 0.24 + k * 14}, ${w * 0.6} ${h * 0.66 + k * 14}, ${w + 10} ${h * 0.36 + k * 14}`,
    opacity: Number((0.3 - k * 0.04).toFixed(2)),
  }));
}

export interface OceanShore {
  sand: string;
  foam: { d: string; opacity: number; width: number }[];
  ripples: string[];
}

/** Hero / lock variant: sea, a wavy shoreline of sand and four foam lines. */
export function oceanShore(w: number, h: number, kind: 'hero' | 'lock'): OceanShore {
  const sl = kind === 'lock' ? 0.16 : 0.3;
  const x0 = kind === 'lock' ? 0.7 : 0.66;
  const pts: [number, number][] = [];
  for (let y = -4; y <= h + 4; y += 6) pts.push([w * x0 + y * sl + 16 * Math.sin(y / 22), y]);

  const sand =
    `M${w + 4} -4 ` + pts.map((p) => `L${f1(p[0])} ${p[1]}`).join(' ') + ` L${w + 4} ${h + 4} Z`;
  const foamPath = (o: number) =>
    pts
      .map((p, i) => `${i ? 'L' : 'M'}${f1(p[0] - o + 3 * Math.sin(p[1] / 7 + o))} ${p[1]}`)
      .join(' ');
  const foam = [2, 9, 17, 26].map((o, i) => ({
    d: foamPath(o),
    opacity: Number((0.9 - i * 0.2).toFixed(2)),
    width: Number((3 - i * 0.6).toFixed(1)),
  }));
  const ripples =
    kind === 'lock'
      ? Array.from({ length: 22 }, (_, i) => {
          const x = (i * 83) % (w * 0.6);
          const y = (i * 61) % h;
          const l = 16 + ((i * 7) % 20);
          return `M${x} ${y} q${l / 2} -4 ${l} 0`;
        })
      : [];
  return { sand, foam, ripples };
}

/* ------------------------------ Heritage ------------------------------ */

export interface Ring {
  cx: number;
  cy: number;
  r: number;
}

const rings = (cx: number, cy: number, rs: readonly number[]): Ring[] =>
  rs.map((r) => ({ cx, cy, r }));

/** Card variant: teal gradient, gold rings bottom-right, red border stripe with maroon ticks. */
export function heritageCard(w: number, h: number) {
  return {
    rings: rings(w - 40, h - 30, [14, 26, 38, 50, 62]),
    stripe: { x: w - 14, width: 14 },
    ticks: Array.from({ length: Math.ceil(h / 22) }, (_, i) => ({ x: w - 14, y: i * 22 + 6 })),
  };
}

/** Hero / lock variant: four colour bands with a zigzag, rings, a wave and woven bars. */
export function heritageBands(w: number, h: number) {
  const bw = w / 4;
  let zig = `M14 -6`;
  const n = Math.ceil(h / 20) + 1;
  for (let i = 0; i < n; i++) zig += ' l12 10 l-12 10';
  return {
    bands: [0, 1, 2, 3].map((i) => ({ x: i * bw, width: bw + 1 })),
    zigzag: zig,
    deepRings: rings(bw * 1.5, h * 0.72, [12, 22, 32, 44]),
    goldRings: rings(bw * 2.5, h * 0.28, [10, 18, 26]),
    wave: `M${bw * 2 + 10} ${h - 20} q20 -30 40 0 t40 0`,
    bars: Array.from({ length: Math.ceil(h / 24) }, (_, i) => ({
      x: bw * 3 + 14,
      y: i * 24 + 4,
      width: bw - 28,
    })),
  };
}
