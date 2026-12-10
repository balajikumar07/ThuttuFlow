/** Pure maths for <Donut>, same as donut() in the design. Tested. */
export interface DonutArc {
  /** visible arc length (minus the 3 px gap) */
  length: number;
  /** stroke-dashoffset (negative running offset) */
  offset: number;
  slot: number;
}

export function donutArcs(
  segments: readonly { value: number; slot: number }[],
  radius: number,
  gap = 3,
): DonutArc[] {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0);
  if (total <= 0) return [];
  const c = 2 * Math.PI * radius;
  let off = 0;
  const out: DonutArc[] = [];
  for (const seg of segments) {
    const v = Math.max(0, seg.value);
    if (v === 0) continue;
    const share = (v / total) * c;
    out.push({ length: Math.max(0, share - gap), offset: -off, slot: seg.slot });
    off += share;
  }
  return out;
}
