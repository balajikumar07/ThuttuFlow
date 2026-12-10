import { ICON_NAMES, isIconName } from '@/components/iconNames';
import { donutArcs } from '@/components/donutGeometry';
import {
  heritageBands,
  heritageCard,
  oceanCardCurves,
  oceanShore,
} from '@/components/Patterns/geometry';
import { SEED_CATEGORIES } from '@/db/seedData';
import { CH, CHART_SLOTS, CHD, chartPalette, resolveScheme, slotColor, TK } from '@/theme';

const HEX = /^#[0-9A-F]{6}$/;

describe('tokens (copied from TK in the design)', () => {
  const sets = Object.entries(TK).flatMap(([theme, modes]) =>
    Object.entries(modes).map(([mode, tokens]) => ({ name: `${theme}/${mode}`, tokens })),
  );

  it('has exactly four sets', () => expect(sets.map((s) => s.name)).toHaveLength(4));

  it('every set has the same token names', () => {
    const keys = Object.keys(TK.ocean.day).sort();
    for (const s of sets) expect(Object.keys(s.tokens).sort()).toEqual(keys);
  });

  it('every colour token is a 6-digit hex', () => {
    for (const s of sets) {
      for (const [k, v] of Object.entries(s.tokens)) {
        if (k === 'shadow' || k === 'navSh') continue;
        expect([s.name, k, v]).toEqual([s.name, k, expect.stringMatching(HEX)]);
      }
    }
  });

  it('spot-checks exact design values', () => {
    expect(TK.ocean.day.brand).toBe('#186663');
    expect(TK.ocean.dark.brand).toBe('#D2AF94');
    expect(TK.heritage.day.link).toBe('#0F7C78');
    expect(TK.heritage.dark.canvas).toBe('#110B09');
    expect(TK.ocean.dark.shadow).toBe('none');
    expect(TK.heritage.dark.navSh).toBe(0.35);
  });

  it('mode "system" follows the phone', () => {
    expect(resolveScheme('system', 'dark')).toBe('dark');
    expect(resolveScheme('system', 'light')).toBe('day');
    expect(resolveScheme('system', null)).toBe('day');
    expect(resolveScheme('day', 'dark')).toBe('day');
  });
});

describe('chart palettes', () => {
  it('7 slots per theme in day and dark', () => {
    for (const p of [CH.ocean, CH.heritage, CHD.ocean, CHD.heritage]) {
      expect(p).toHaveLength(CHART_SLOTS);
      for (const c of p) expect(c).toMatch(HEX);
    }
    expect(chartPalette('heritage', 'dark')).toBe(CHD.heritage);
  });

  it('slotColor wraps safely', () => {
    expect(slotColor(CH.ocean, 0)).toBe('#186663');
    expect(slotColor(CH.ocean, 7)).toBe('#186663');
    expect(slotColor(CH.ocean, -1)).toBe('#A6B5B4');
  });
});

describe('icons', () => {
  it('every seeded category uses a known icon', () => {
    for (const c of SEED_CATEGORIES) expect(isIconName(c.icon)).toBe(true);
  });
  it('icon names are unique', () => expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length));
});

describe('pattern geometry (ported from oceanPat / heritagePat)', () => {
  it('is deterministic', () => {
    expect(oceanShore(343, 200, 'hero')).toEqual(oceanShore(343, 200, 'hero'));
    expect(heritageBands(343, 200)).toEqual(heritageBands(343, 200));
  });

  it('ocean: 6 card curves, 4 foam lines, ripples only on lock', () => {
    const curves = oceanCardCurves(272, 164);
    expect(curves).toHaveLength(6);
    expect(curves[0]!.opacity).toBe(0.3);
    expect(curves[5]!.opacity).toBe(0.1);
    const hero = oceanShore(343, 200, 'hero');
    expect(hero.foam.map((f) => f.width)).toEqual([3, 2.4, 1.8, 1.2]);
    expect(hero.ripples).toHaveLength(0);
    expect(oceanShore(375, 300, 'lock').ripples).toHaveLength(22);
    expect(hero.sand.startsWith('M347 -4 ')).toBe(true);
    expect(hero.sand.endsWith('Z')).toBe(true);
  });

  it('heritage: four bands, rings and woven bars sized to the box', () => {
    const g = heritageBands(400, 200);
    expect(g.bands.map((b) => b.x)).toEqual([0, 100, 200, 300]);
    expect(g.deepRings.map((r) => r.r)).toEqual([12, 22, 32, 44]);
    expect(g.goldRings.map((r) => r.r)).toEqual([10, 18, 26]);
    expect(g.bars).toHaveLength(Math.ceil(200 / 24));
    const card = heritageCard(272, 164);
    expect(card.stripe.x).toBe(258);
    expect(card.ticks).toHaveLength(Math.ceil(164 / 22));
  });
});

describe('donut arcs', () => {
  it('splits the circle by value with 3 px gaps', () => {
    const r = 70;
    const c = 2 * Math.PI * r;
    const arcs = donutArcs(
      [
        { value: 300, slot: 0 },
        { value: 100, slot: 1 },
      ],
      r,
    );
    expect(arcs).toHaveLength(2);
    expect(arcs[0]!.length).toBeCloseTo(c * 0.75 - 3);
    expect(arcs[1]!.offset).toBeCloseTo(-c * 0.75);
  });

  it('is empty for zero data and skips zero slices', () => {
    expect(donutArcs([], 70)).toEqual([]);
    expect(donutArcs([{ value: 0, slot: 0 }], 70)).toEqual([]);
    expect(
      donutArcs(
        [
          { value: 0, slot: 0 },
          { value: 5, slot: 2 },
        ],
        70,
      ),
    ).toHaveLength(1);
  });
});
