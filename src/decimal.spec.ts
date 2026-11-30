import { describe, expect, it } from 'bun:test';
import { Decimal, divRem, type Rounding } from './decimal';

const d = (value: string) => Decimal.parse(value);

describe('Decimal.parse(value)', () => {
  it('reads sign, coefficient and exponent', () => {
    expect({ ...d('123.45') }).toEqual({ sign: 1, coef: 12345n, exp: -2 });
    expect({ ...d('-0.05') }).toEqual({ sign: -1, coef: 5n, exp: -2 });
    expect({ ...d('+7') }).toEqual({ sign: 1, coef: 7n, exp: 0 });
    expect({ ...d('1.20E+3') }).toEqual({ sign: 1, coef: 120n, exp: 1 });
    expect({ ...d('5e-3') }).toEqual({ sign: 1, coef: 5n, exp: -3 });
    expect({ ...d('.5') }).toEqual({ sign: 1, coef: 5n, exp: -1 });
    expect({ ...d('5.') }).toEqual({ sign: 1, coef: 5n, exp: 0 });
  });

  it('keeps trailing zeros', () => {
    expect(d('1.500').toString()).toBe('1.500');
    expect(d('0.00').toString()).toBe('0.00');
  });

  it('has no negative zero', () => {
    expect(d('-0').sign).toBe(1);
    expect(d('-0.00').toString()).toBe('0.00');
  });

  it('throws on malformed input', () => {
    for (const value of ['', ' 1', '1 ', '1,5', '.', '-', '1e', 'e5', '1.2.3', 'NaN', 'Infinity', '0x10']) {
      expect(() => d(value)).toThrow(RangeError);
    }
  });

  it('throws on exponents out of range', () => {
    expect(() => d('1e6145')).toThrow(RangeError);
    expect(() => d('1e-6177')).toThrow(RangeError);
    expect(() => d('1e99999999999999999999')).toThrow(RangeError);
  });
});

describe('Decimal.from(value)', () => {
  it('reads numbers from their shortest form', () => {
    expect(Decimal.from(0.1).toString()).toBe('0.1');
    expect(Decimal.from(-2.5).toString()).toBe('-2.5');
    expect(Decimal.from(1e21).toString()).toBe('1000000000000000000000');
    expect(Decimal.from(1e-7).toString()).toBe('0.0000001');
    expect(Decimal.from(-0).toString()).toBe('0');
  });

  it('reads bigints and strings, and returns decimals as is', () => {
    const value = d('1.5');

    expect(Decimal.from(-12345678901234567890n).toString()).toBe('-12345678901234567890');
    expect(Decimal.from('1.50').toString()).toBe('1.50');
    expect(Decimal.from(value)).toBe(value);
  });

  it('throws on non-finite numbers', () => {
    expect(() => Decimal.from(NaN)).toThrow(RangeError);
    expect(() => Decimal.from(Infinity)).toThrow(RangeError);
    expect(() => Decimal.from(-Infinity)).toThrow(RangeError);
  });
});

describe('new Decimal({ sign, coef, exp })', () => {
  it('builds a decimal from its fields', () => {
    expect(new Decimal({ sign: -1, coef: 314n, exp: -2 }).toString()).toBe('-3.14');
  });

  it('throws on invalid fields', () => {
    expect(() => new Decimal({ sign: 1, coef: -1n, exp: 0 })).toThrow(RangeError);
    expect(() => new Decimal({ sign: 1, coef: 1n, exp: 0.5 })).toThrow(RangeError);
    // @ts-expect-error sign must be 1 or -1
    expect(() => new Decimal({ sign: 0, coef: 1n, exp: 0 })).toThrow(RangeError);
  });
});

describe('arithmetic', () => {
  it('adds and subtracts exactly, at the smaller exponent', () => {
    expect(d('1.10').add(2).toString()).toBe('3.10');
    expect(d('1.3').sub('1.07').toString()).toBe('0.23');
    expect(d('1.3').sub('1.30').toString()).toBe('0.00');
    expect(d('1.3').sub('2.07').toString()).toBe('-0.77');
    expect(Decimal.from(0.1).add(0.2).toString()).toBe('0.3');
    expect(d('1e3').add(1).toString()).toBe('1001');
  });

  it('multiplies exactly', () => {
    expect(d('1.5').mult('2.0').toString()).toBe('3.00');
    expect(d('-1.20').mult(3).toString()).toBe('-3.60');
    expect(d('7').mult(-0).toString()).toBe('0');
    expect(d('0.9').mult('0.8').toString()).toBe('0.72');
  });

  it('divides exactly when it can, keeping the ideal exponent', () => {
    expect(d('1').div(4).toString()).toBe('0.25');
    expect(d('10').div(5).toString()).toBe('2');
    expect(d('1.00').div(1).toString()).toBe('1.00');
    expect(d('2.40').div(2).toString()).toBe('1.20');
    expect(d('1000').div(100).toString()).toBe('10');
    expect(d('-12').div('0.5').toString()).toBe('-24');
    expect(d('0.00').div(7).toString()).toBe('0.00');
  });

  it('rounds inexact quotients half up to 34 significant digits', () => {
    expect(d('1').div(3).toString()).toBe('0.3333333333333333333333333333333333');
    expect(d('2').div(3).toString()).toBe('0.6666666666666666666666666666666667');
    expect(d('-2').div(3).toString()).toBe('-0.6666666666666666666666666666666667');
    expect(d('1000').div(3).toString()).toBe('333.3333333333333333333333333333333');
    expect(d('1').div(7).round(2).toString()).toBe('0.14');
  });

  it('carries a rounded quotient into an extra digit', () => {
    // 9.99…95 (35 nines then a 5) / 1 rounds up to 10.000…
    expect(d(`9.${'9'.repeat(33)}5`).div(1).toString()).toBe(`10.${'0'.repeat(32)}`);
  });

  it('throws on division by zero', () => {
    expect(() => d('1').div(0)).toThrow(RangeError);
    expect(() => d('0').div('0.00')).toThrow(RangeError);
    expect(() => divRem(d('1'), 0)).toThrow(RangeError);
    expect(() => d('1').rem(0)).toThrow(RangeError);
  });

  it('divides to an integer, with the remainder taking the dividend sign', () => {
    expect(divRem(d('2'), 1).map(String)).toEqual(['2', '0']);
    expect(divRem(d('10'), 3).map(String)).toEqual(['3', '1']);
    expect(divRem(d('-10'), 3).map(String)).toEqual(['-3', '-1']);
    expect(divRem(d('10.2'), 1).map(String)).toEqual(['10', '0.2']);
    expect(d('2.1').rem(3).toString()).toBe('2.1');
    expect(d('3.6').rem('1.3').toString()).toBe('1.0');
  });

  it('divides to an exact integer, even past 34 digits', () => {
    const [q, r] = divRem(d(`1${'0'.repeat(39)}1`), 3);

    expect(q.toString()).toBe('3'.repeat(40));
    expect(r.toString()).toBe('2');
    expect(divRem(d(`0.${'9'.repeat(40)}`), '0.000001')[0].toString()).toBe('999999');
  });

  it('has no public `divInt` or `divRem`', () => {
    expect(['divInt', 'divRem'].filter((name) => name in d('1'))).toEqual([]);
  });

  it('negates and takes the absolute value', () => {
    expect(d('1.50').negate().toString()).toBe('-1.50');
    expect(d('-1.50').negate().toString()).toBe('1.50');
    expect(d('0').negate().sign).toBe(1);
    expect(d('-2.1').abs().toString()).toBe('2.1');
  });

  it('takes square roots, exactly when it can', () => {
    expect(d('4').sqrt().toString()).toBe('2');
    expect(d('100').sqrt().toString()).toBe('10');
    expect(d('0.25').sqrt().toString()).toBe('0.5');
    expect(d('1.00').sqrt().toString()).toBe('1.0');
    expect(d('0.39').sqrt().toString()).toBe('0.6244997998398398205846893120939794');
    expect(d('2').sqrt().toString()).toBe('1.414213562373095048801688724209698');
    expect(d('0').sqrt().toString()).toBe('0');
    expect(d('-0').sqrt().toString()).toBe('0');
  });

  it('throws on the square root of a negative', () => {
    expect(() => d('-1').sqrt()).toThrow(RangeError);
  });

  it('never mutates its operands', () => {
    const a = d('1.5');

    a.add(1); a.mult(2); a.div(3); a.round(); a.negate();

    expect(a.toString()).toBe('1.5');
  });
});

describe('round(places, mode)', () => {
  const inputs = ['5.5', '2.5', '1.6', '1.1', '1.0', '-1.0', '-1.1', '-1.6', '-2.5', '-5.5'];

  const table: Record<Rounding, string[]> = {
    up:        ['6', '3', '2', '2', '1', '-1', '-2', '-2', '-3', '-6'],
    down:      ['5', '2', '1', '1', '1', '-1', '-1', '-1', '-2', '-5'],
    ceiling:   ['6', '3', '2', '2', '1', '-1', '-1', '-1', '-2', '-5'],
    floor:     ['5', '2', '1', '1', '1', '-1', '-2', '-2', '-3', '-6'],
    half_up:   ['6', '3', '2', '1', '1', '-1', '-1', '-2', '-3', '-6'],
    half_down: ['5', '2', '2', '1', '1', '-1', '-1', '-2', '-2', '-5'],
    half_even: ['6', '2', '2', '1', '1', '-1', '-1', '-2', '-2', '-6'],
  };

  for (const [mode, expected] of Object.entries(table)) {
    it(`rounds with \`${mode}\``, () => {
      expect(inputs.map((input) => d(input).round(0, mode as Rounding).toString())).toEqual(expected);
    });
  }

  it('defaults to 0 places, half up', () => {
    expect(d('1.234').round().toString()).toBe('1');
    expect(d('2.5').round().toString()).toBe('3');
  });

  it('results in exactly `places` fraction digits', () => {
    expect(d('1.234').round(1).toString()).toBe('1.2');
    expect(d('1.235').round(2).toString()).toBe('1.24');
    expect(d('1.5').round(3).toString()).toBe('1.500');
    expect(d('0.0049').round(2).toString()).toBe('0.00');
    expect(d('-0.001').round(2).sign).toBe(1);
  });

  it('rounds to tens, hundreds, … with negative places', () => {
    expect(d('123').round(-1).toString()).toBe('120');
    expect(d('155').round(-1).toString('raw')).toBe('16E1');
    expect(d('949').round(-2).toString()).toBe('900');
  });

  it('carries into a new digit', () => {
    expect(d('9.99').round(1).toString()).toBe('10.0');
    expect(d('-9.95').round(1).toString()).toBe('-10.0');
  });
});

describe('normalize() and scale()', () => {
  it('drops trailing zeros', () => {
    expect(d('1.500').normalize().toString()).toBe('1.5');
    expect(d('100').normalize().toString('raw')).toBe('1E2');
    expect(d('0.00').normalize().toString('raw')).toBe('0');
    expect(d('-2.0').normalize().toString()).toBe('-2');
  });

  it('counts fraction digits, trailing zeros included', () => {
    expect(d('1.500').scale()).toBe(3);
    expect(d('12').scale()).toBe(0);
    expect(d('1e3').scale()).toBe(0);
  });
});

describe('comparison', () => {
  it('compares numerically, whatever the exponent', () => {
    expect(d('1.0').compare('1.00')).toBe(0);
    expect(d('1.0').compare(2)).toBe(-1);
    expect(d('-1').compare('-1.5')).toBe(1);
    expect(d('1e2').compare(100n)).toBe(0);
    expect(Decimal.compare(d('0.1'), d('0.10'))).toBe(0);
  });

  it('has boolean predicates', () => {
    const one = d('1.0');

    expect([one.eq(1), one.gt(1), one.lt(1), one.gte(1), one.lte(1)]).toEqual([true, false, false, true, true]);
    expect([one.eq(2), one.gt(2), one.lt(2), one.gte(2), one.lte(2)]).toEqual([false, false, true, false, true]);
    expect([one.eq(0), one.gt(0), one.lt(0), one.gte(0), one.lte(0)]).toEqual([false, true, false, true, false]);
  });

  it('sorts, min and max', () => {
    const values = [d('2.5'), d('-1'), d('10'), d('2.50')];

    expect(Decimal.sort(values).map(String)).toEqual(['-1', '2.5', '2.50', '10']);
    expect(values.toSorted(Decimal.compare).map(String)).toEqual(['-1', '2.5', '2.50', '10']);
    expect(values.map(String)).toEqual(['2.5', '-1', '10', '2.50']);
    expect(Decimal.min(values).toString()).toBe('-1');
    expect(Decimal.max(values).toString()).toBe('10');
    expect(() => Decimal.min([])).toThrow(RangeError);
  });

  it('only sorts decimals', () => {
    // type-level only, never called
    const typecheck = () => {
      // @ts-expect-error numbers are not decimals
      Decimal.sort([1, 2]);
    };

    expect(typecheck).toBeFunction();
  });
});

describe('predicates', () => {
  it('tells integers apart', () => {
    expect(d('1.00').isInteger()).toBe(true);
    expect(d('1e3').isInteger()).toBe(true);
    expect(d('1.10').isInteger()).toBe(false);
  });

  it('tells the sign', () => {
    expect([d('1').isPositive(), d('1').isNegative()]).toEqual([true, false]);
    expect([d('-1').isPositive(), d('-1').isNegative()]).toEqual([false, true]);
    expect([d('0').isPositive(), d('0').isNegative()]).toEqual([false, false]);
  });

  it('is a type guard', () => {
    expect(Decimal.is(d('1'))).toBe(true);
    expect(Decimal.is(1)).toBe(false);
    expect(Decimal.is('1')).toBe(false);
  });
});

describe('conversion', () => {
  it('converts to a bigint when there is no fraction', () => {
    expect(d('-12.00').toBigInt()).toBe(-12n);
    expect(d('1.2e3').toBigInt()).toBe(1200n);
    expect(() => d('1.10').toBigInt()).toThrow(RangeError);
  });

  it('converts to the nearest number', () => {
    expect(d('0.1').toNumber()).toBe(0.1);
    expect(d('-1.5e3').toNumber()).toBe(-1500);
    expect(d('1.00000000000000000001').toNumber()).toBe(1);
  });

  it('formats as a string', () => {
    const cases: [string, Record<'normal' | 'scientific' | 'raw' | 'xsd', string>][] = [
      ['123',       { normal: '123',       scientific: '123',       raw: '123',     xsd: '123.0' }],
      ['-123.45',   { normal: '-123.45',   scientific: '-123.45',   raw: '-12345E-2', xsd: '-123.45' }],
      ['1.00',      { normal: '1.00',      scientific: '1.00',      raw: '100E-2',  xsd: '1.0' }],
      ['123e1',     { normal: '1230',      scientific: '1.23E+3',   raw: '123E1',   xsd: '1230.0' }],
      ['0.000001',  { normal: '0.000001',  scientific: '0.000001',  raw: '1E-6',    xsd: '0.000001' }],
      ['0.0000001', { normal: '0.0000001', scientific: '1E-7',      raw: '1E-7',    xsd: '0.0000001' }],
      ['0.00',      { normal: '0.00',      scientific: '0.00',      raw: '0E-2',    xsd: '0.0' }],
      ['5e2',       { normal: '500',       scientific: '5E+2',      raw: '5E2',     xsd: '500.0' }],
    ];

    for (const [input, formats] of cases) {
      for (const [format, expected] of Object.entries(formats)) {
        expect([input, format, d(input).toString(format as keyof typeof formats)]).toEqual([input, format, expected]);
      }
    }
  });

  it('serializes as a normal string', () => {
    expect(JSON.stringify({ price: d('1.50') })).toBe('{"price":"1.50"}');
    expect(`${d('1e3')}`).toBe('1000');
  });

  it('round-trips through its string forms', () => {
    for (const input of ['123', '-123.45', '1.00', '123e1', '0.0000001', '0.00']) {
      expect({ ...d(d(input).toString('raw')) }).toEqual({ ...d(input) });
      expect({ ...d(d(input).toString('scientific')) }).toEqual({ ...d(input) });
    }
  });
});
