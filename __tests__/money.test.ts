import {
  applyAmountKey,
  formatAmountDraft,
  formatINR,
  groupIndian,
  MASK,
  parseAmountInput,
  type AmountKey,
} from '@/domain/money';

describe('groupIndian', () => {
  it.each([
    ['0', '0'],
    ['999', '999'],
    ['1000', '1,000'],
    ['12345', '12,345'],
    ['124500', '1,24,500'],
    ['1234567', '12,34,567'],
    ['123456789', '12,34,56,789'],
  ])('%s → %s', (input, out) => expect(groupIndian(input)).toBe(out));

  it('rejects non-digits', () => expect(() => groupIndian('12.5')).toThrow());
});

describe('formatINR (paise in, Indian format out)', () => {
  it.each([
    [0, '₹0'],
    [5, '₹0.05'],
    [34950, '₹349.50'],
    [34900, '₹349'],
    [12450000, '₹1,24,500'],
    [12450050, '₹1,24,500.50'],
    [999999999, '₹99,99,999.99'],
  ])('%i → %s', (paise, out) => expect(formatINR(paise)).toBe(out));

  it('uses the true minus sign for negatives (auto)', () => {
    expect(formatINR(-120000)).toBe('−₹1,200');
  });

  it('forces signs: plus / minus / none', () => {
    expect(formatINR(200000, { sign: 'plus' })).toBe('+₹2,000');
    expect(formatINR(34950, { sign: 'minus' })).toBe('−₹349.50');
    expect(formatINR(-34950, { sign: 'none' })).toBe('₹349.50');
    expect(formatINR(0, { sign: 'plus' })).toBe('₹0');
  });

  it('masks every amount when the eye is on', () => {
    expect(formatINR(12450000, { masked: true })).toBe(MASK);
    expect(formatINR(-1, { masked: true, sign: 'minus' })).toBe('₹ •••••');
  });

  it('refuses floats (money is integer paise)', () => {
    expect(() => formatINR(349.5)).toThrow(/integer/);
    expect(() => formatINR(Number.NaN)).toThrow();
  });
});

describe('parseAmountInput', () => {
  it.each([
    ['349', 34900],
    ['349.5', 34950],
    ['349.50', 34950],
    ['₹349.50', 34950],
    ['₹1,24,500.50', 12450050],
    ['Rs. 2,000', 200000],
    ['INR 75', 7500],
    [' 0.05 ', 5],
    ['.5', 50],
    ['007', 700],
    ['9999999.99', 999999999],
  ])('"%s" → %i paise', (input, paise) => {
    expect(parseAmountInput(input)).toEqual({ ok: true, paise });
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['.', 'empty'],
    ['0', 'zero'],
    ['0.00', 'zero'],
    ['abc', 'invalid'],
    ['-5', 'invalid'],
    ['1.2.3', 'invalid'],
    ['1.234', 'too_many_decimals'],
    ['10000000', 'too_large'],
  ])('"%s" → %s', (input, error) => {
    expect(parseAmountInput(input)).toEqual({ ok: false, error });
  });

  it('never produces float rounding errors', () => {
    // 0.1 + 0.2 style traps: every 2-decimal value maps to an exact integer
    for (let p = 1; p < 1000; p += 7) {
      const s = `${Math.floor(p / 100)}.${String(p % 100).padStart(2, '0')}`;
      expect(parseAmountInput(s)).toEqual({ ok: true, paise: p });
    }
  });
});

describe('applyAmountKey (Add entry keypad, same as the design)', () => {
  const type = (keys: string) =>
    [...keys].reduce((d, k) => applyAmountKey(d, (k === '<' ? 'del' : k) as AmountKey), '');

  it('types digits and a decimal', () => expect(type('349.50')).toBe('349.50'));
  it('allows only one dot', () => expect(type('3..4.9')).toBe('3.49'));
  it('limits to 2 decimals', () => expect(type('1.999')).toBe('1.99'));
  it('limits to 7 rupee digits', () => expect(type('123456789')).toBe('1234567'));
  it('a leading dot becomes 0.', () => expect(type('.5')).toBe('0.5'));
  it('replaces a lone 0', () => expect(type('05')).toBe('5'));
  it('deletes', () => expect(type('349<<')).toBe('3'));
  it('delete on empty stays empty', () => expect(type('<')).toBe(''));
  it('the draft parses to paise', () => {
    expect(parseAmountInput(type('349.5'))).toEqual({ ok: true, paise: 34950 });
  });
});

describe('formatAmountDraft', () => {
  it.each([
    ['', '0'],
    ['0.', '0.'],
    ['124500', '1,24,500'],
    ['124500.5', '1,24,500.5'],
    ['1234567.89', '12,34,567.89'],
  ])('"%s" → "%s"', (d, out) => expect(formatAmountDraft(d)).toBe(out));
});
