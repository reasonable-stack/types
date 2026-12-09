import { type Rounding, Decimal } from './decimal.js';
import { describe, expect, test } from 'bun:test';

const d = (value: string | number | bigint) => Decimal.from(value);

describe('Decimal.from (strings)', () => {
  test('reads sign, coefficient and exponent', () => {
    expect({ ...d('123.45') }).toEqual({ sign: 1, coef: 12345n, exp: -2 });
    expect({ ...d('-0.05') }).toEqual({ sign: -1, coef: 5n, exp: -2 });
    expect({ ...d('+7') }).toEqual({ sign: 1, coef: 7n, exp: 0 });
    expect({ ...d('1.20E+3') }).toEqual({ sign: 1, coef: 120n, exp: 1 });
    expect({ ...d('5e-3') }).toEqual({ sign: 1, coef: 5n, exp: -3 });
    expect({ ...d('.5') }).toEqual({ sign: 1, coef: 5n, exp: -1 });
    expect({ ...d('5.') }).toEqual({ sign: 1, coef: 5n, exp: 0 });
  });

  test('keeps trailing zeros', () => {
    expect(d('1.500').toString()).toBe('1.500');
    expect(d('0.00').toString()).toBe('0.00');
  });

  test('has no negative zero', () => {
    expect(d('-0').sign).toBe(1);
    expect(d('-0.00').toString()).toBe('0.00');
  });

  test.each(['', ' 1', '1 ', '1,5', '.', '-', '1e', 'e5', '1.2.3', 'NaN', 'Infinity', '0x10'])('rejects the malformed %p with a SyntaxError', (value) => {
    expect(() => Decimal.from(value)).toThrow(SyntaxError);
  });

  test.each(['1e6145', '1e-6177', '1e99999999999999999999'])('rejects the out-of-range exponent in %p with a RangeError', (value) => {
    expect(() => Decimal.from(value)).toThrow(RangeError);
  });
});

describe('Decimal.from', () => {
  test('reads numbers from their shortest form', () => {
    expect(d(0.1).toString()).toBe('0.1');
    expect(d(-2.5).toString()).toBe('-2.5');
    expect(d(1e21).toString()).toBe('1000000000000000000000');
    expect(d(1e-7).toString()).toBe('0.0000001');
    expect(d(-0).toString()).toBe('0');
  });

  test('reads bigints and strings', () => {
    expect(d(-12345678901234567890n).toString()).toBe('-12345678901234567890');
    expect(d('1.50').toString()).toBe('1.50');
  });

  test('returns decimals as is', () => {
    const value = d('1.5');

    expect(Decimal.from(value)).toBe(value);
  });

  test.each([NaN, Infinity, -Infinity])('rejects %p with a RangeError', (value) => {
    expect(() => Decimal.from(value)).toThrow(RangeError);
  });

  test('rejects malformed strings with a SyntaxError', () => {
    expect(() => Decimal.from('abc')).toThrow(SyntaxError);
  });
});

describe('new Decimal', () => {
  test('builds a decimal from its fields', () => {
    expect(new Decimal({ sign: -1, coef: 314n, exp: -2 }).toString()).toBe('-3.14');
  });

  test('throws a RangeError on invalid fields', () => {
    expect(() => new Decimal({ sign: 1, coef: -1n, exp: 0 })).toThrow(RangeError);
    expect(() => new Decimal({ sign: 1, coef: 1n, exp: 0.5 })).toThrow(RangeError);
    expect(() => new Decimal({ sign: 1, coef: 1n, exp: 6145 })).toThrow(RangeError);
    // @ts-expect-error sign must be 1 or -1
    expect(() => new Decimal({ sign: 0, coef: 1n, exp: 0 })).toThrow(RangeError);
  });
});

describe('arithmetic', () => {
  test('adds and subtracts exactly, at the smaller exponent', () => {
    expect(d('1.10').add(d(2)).toString()).toBe('3.10');
    expect(d('1.3').sub(d('1.07')).toString()).toBe('0.23');
    expect(d('1.3').sub(d('1.30')).toString()).toBe('0.00');
    expect(d('1.3').sub(d('2.07')).toString()).toBe('-0.77');
    expect(d(0.1).add(d(0.2)).toString()).toBe('0.3');
    expect(d('1e3').add(d(1)).toString()).toBe('1001');
  });

  test('multiplies exactly', () => {
    expect(d('1.5').mult(d('2.0')).toString()).toBe('3.00');
    expect(d('-1.20').mult(d(3)).toString()).toBe('-3.60');
    expect(d('7').mult(d(-0)).toString()).toBe('0');
    expect(d('0.9').mult(d('0.8')).toString()).toBe('0.72');
  });

  test('throws a RangeError when multiplication overflows the exponent', () => {
    expect(() => d('1e6144').mult(d('1e1'))).toThrow(RangeError);
  });

  test('divides exactly when it can, keeping the ideal exponent', () => {
    expect(d('1').div(d(4)).toString()).toBe('0.25');
    expect(d('10').div(d(5)).toString()).toBe('2');
    expect(d('1.00').div(d(1)).toString()).toBe('1.00');
    expect(d('2.40').div(d(2)).toString()).toBe('1.20');
    expect(d('1000').div(d(100)).toString()).toBe('10');
    expect(d('-12').div(d('0.5')).toString()).toBe('-24');
    expect(d('0.00').div(d(7)).toString()).toBe('0.00');
  });

  test('rounds inexact quotients half up to 34 significant digits', () => {
    expect(d('1').div(d(3)).toString()).toBe('0.3333333333333333333333333333333333');
    expect(d('2').div(d(3)).toString()).toBe('0.6666666666666666666666666666666667');
    expect(d('-2').div(d(3)).toString()).toBe('-0.6666666666666666666666666666666667');
    expect(d('1000').div(d(3)).toString()).toBe('333.3333333333333333333333333333333');
    expect(d('1').div(d(7)).round(2).toString()).toBe('0.14');
  });

  test('carries a rounded quotient into an extra digit', () => {
    // 9.99…95 (34 nines then a 5) / 1 rounds up to 10.000…
    expect(d(`9.${'9'.repeat(33)}5`).div(d(1)).toString()).toBe(`10.${'0'.repeat(32)}`);
  });

  test('throws a RangeError on division by zero', () => {
    expect(() => d('1').div(d(0))).toThrow(RangeError);
    expect(() => d('0').div(d('0.00'))).toThrow(RangeError);
    expect(() => d('1').rem(d(0))).toThrow(RangeError);
  });

  test('throws a RangeError when the quotient exponent is out of range', () => {
    expect(() => d('1e-6176').div(d('1e1'))).toThrow(RangeError);
    expect(() => d('0e-6176').div(d('1e1'))).toThrow(RangeError);
  });

  test('takes the remainder with the sign of the dividend', () => {
    expect(d('10').rem(d(3)).toString()).toBe('1');
    expect(d('-10').rem(d(3)).toString()).toBe('-1');
    expect(d('10.2').rem(d(1)).toString()).toBe('0.2');
    expect(d('2.1').rem(d(3)).toString()).toBe('2.1');
    expect(d('3.6').rem(d('1.3')).toString()).toBe('1.0');
  });

  test('negates and takes the absolute value', () => {
    expect(d('1.50').negate().toString()).toBe('-1.50');
    expect(d('-1.50').negate().toString()).toBe('1.50');
    expect(d('0').negate().sign).toBe(1);
    expect(d('-2.1').abs().toString()).toBe('2.1');
  });

  test('takes square roots, exactly when it can', () => {
    expect(d('4').sqrt().toString()).toBe('2');
    expect(d('100').sqrt().toString()).toBe('10');
    expect(d('0.25').sqrt().toString()).toBe('0.5');
    expect(d('1.00').sqrt().toString()).toBe('1.0');
    expect(d('0.39').sqrt().toString()).toBe('0.6244997998398398205846893120939794');
    expect(d('2').sqrt().toString()).toBe('1.414213562373095048801688724209698');
    expect(d('0').sqrt().toString()).toBe('0');
    expect(d('-0').sqrt().toString()).toBe('0');
  });

  test('throws a RangeError for the square root of a negative', () => {
    expect(() => d('-1').sqrt()).toThrow(RangeError);
  });

  test('never mutates its operands', () => {
    const a = d('1.5');

    a.add(d(1)); a.mult(d(2)); a.div(d(3)); a.round(); a.negate();

    expect(a.toString()).toBe('1.5');
  });
});

describe('Decimal#round', () => {
  const inputs = ['5.5', '2.5', '1.6', '1.1', '1.0', '-1.0', '-1.1', '-1.6', '-2.5', '-5.5'];

  test.each<[Rounding, string[]]>([
    ['up',        ['6', '3', '2', '2', '1', '-1', '-2', '-2', '-3', '-6']],
    ['down',      ['5', '2', '1', '1', '1', '-1', '-1', '-1', '-2', '-5']],
    ['ceiling',   ['6', '3', '2', '2', '1', '-1', '-1', '-1', '-2', '-5']],
    ['floor',     ['5', '2', '1', '1', '1', '-1', '-2', '-2', '-3', '-6']],
    ['half_up',   ['6', '3', '2', '1', '1', '-1', '-1', '-2', '-3', '-6']],
    ['half_down', ['5', '2', '2', '1', '1', '-1', '-1', '-2', '-2', '-5']],
    ['half_even', ['6', '2', '2', '1', '1', '-1', '-1', '-2', '-2', '-6']],
  ])('rounds with %p', (mode, expected) => {
    expect(inputs.map((input) => d(input).round(0, mode).toString())).toEqual(expected);
  });

  test('defaults to 0 places, half up', () => {
    expect(d('1.234').round().toString()).toBe('1');
    expect(d('2.5').round().toString()).toBe('3');
  });

  test('results in exactly `places` fraction digits', () => {
    expect(d('1.234').round(1).toString()).toBe('1.2');
    expect(d('1.235').round(2).toString()).toBe('1.24');
    expect(d('1.5').round(3).toString()).toBe('1.500');
    expect(d('0.0049').round(2).toString()).toBe('0.00');
    expect(d('-0.001').round(2).sign).toBe(1);
  });

  test('rounds to tens, hundreds, … with negative places', () => {
    expect(d('123').round(-1).toString()).toBe('120');
    expect(d('155').round(-1).toString('raw')).toBe('16E1');
    expect(d('949').round(-2).toString()).toBe('900');
  });

  test('carries into a new digit', () => {
    expect(d('9.99').round(1).toString()).toBe('10.0');
    expect(d('-9.95').round(1).toString()).toBe('-10.0');
  });

  test('throws a RangeError for non-integer places', () => {
    expect(() => d('1').round(1.5)).toThrow(RangeError);
  });
});

describe('Decimal#normalize / Decimal#scale', () => {
  test('drops trailing zeros', () => {
    expect(d('1.500').normalize().toString()).toBe('1.5');
    expect(d('100').normalize().toString('raw')).toBe('1E2');
    expect(d('0.00').normalize().toString('raw')).toBe('0');
    expect(d('-2.0').normalize().toString()).toBe('-2');
  });

  test('counts fraction digits, trailing zeros included', () => {
    expect(d('1.500').scale()).toBe(3);
    expect(d('12').scale()).toBe(0);
    expect(d('1e3').scale()).toBe(0);
  });
});

describe('comparison', () => {
  test('compares numerically, whatever the exponent', () => {
    expect(d('1.0').compare(d('1.00'))).toBe(0);
    expect(d('1.0').compare(d(2))).toBe(-1);
    expect(d('-1').compare(d('-1.5'))).toBe(1);
    expect(d('1e2').compare(d(100n))).toBe(0);
  });

  test('has boolean predicates', () => {
    const one = d('1.0');
    const at  = (n: number) => [one.eq(d(n)), one.gt(d(n)), one.lt(d(n)), one.gte(d(n)), one.lte(d(n))];

    expect(at(1)).toEqual([true, false, false, true, true]);
    expect(at(2)).toEqual([false, false, true, false, true]);
    expect(at(0)).toEqual([false, true, false, true, false]);
  });

  test('sort, min and max', () => {
    const values = [d('2.5'), d('-1'), d('10'), d('2.50')];

    expect(Decimal.sort([...values]).map(String)).toEqual(['-1', '2.5', '2.50', '10']);
    expect(Decimal.min(values).toString()).toBe('-1');
    expect(Decimal.max(values).toString()).toBe('10');
    expect(() => Decimal.min([])).toThrow(RangeError);
    expect(() => Decimal.max([])).toThrow(RangeError);
  });

  test('only accepts decimals', () => {
    // type-level only, never called
    const typecheck = () => {
      // @ts-expect-error numbers are not decimals
      Decimal.sort([1, 2]);
      // @ts-expect-error operands must be decimals
      d('1').add(1);
    };

    expect(typecheck).toBeFunction();
  });
});

describe('predicates', () => {
  test('tells integers apart', () => {
    expect(d('1.00').isInteger()).toBe(true);
    expect(d('1e3').isInteger()).toBe(true);
    expect(d('1.10').isInteger()).toBe(false);
  });

  test('tells the sign', () => {
    expect([d('1').isPositive(),  d('1').isNegative()]).toEqual([true, false]);
    expect([d('-1').isPositive(), d('-1').isNegative()]).toEqual([false, true]);
    expect([d('0').isPositive(),  d('0').isNegative()]).toEqual([false, false]);
  });
});

describe('conversion', () => {
  test('converts to a bigint when there is no fraction', () => {
    expect(d('-12.00').toBigInt()).toBe(-12n);
    expect(d('1.2e3').toBigInt()).toBe(1200n);
    expect(() => d('1.10').toBigInt()).toThrow(RangeError);
  });

  test('converts to the nearest number', () => {
    expect(d('0.1').toNumber()).toBe(0.1);
    expect(d('-1.5e3').toNumber()).toBe(-1500);
    expect(d('1.00000000000000000001').toNumber()).toBe(1);
  });

  test.each<[string, Record<'normal' | 'scientific' | 'raw' | 'xsd', string>]>([
    ['123',       { normal: '123',       scientific: '123',     raw: '123',       xsd: '123.0'     }],
    ['-123.45',   { normal: '-123.45',   scientific: '-123.45', raw: '-12345E-2', xsd: '-123.45'   }],
    ['1.00',      { normal: '1.00',      scientific: '1.00',    raw: '100E-2',    xsd: '1.0'       }],
    ['123e1',     { normal: '1230',      scientific: '1.23E+3', raw: '123E1',     xsd: '1230.0'    }],
    ['0.000001',  { normal: '0.000001',  scientific: '0.000001', raw: '1E-6',     xsd: '0.000001'  }],
    ['0.0000001', { normal: '0.0000001', scientific: '1E-7',    raw: '1E-7',      xsd: '0.0000001' }],
    ['0.00',      { normal: '0.00',      scientific: '0.00',    raw: '0E-2',      xsd: '0.0'       }],
    ['5e2',       { normal: '500',       scientific: '5E+2',    raw: '5E2',       xsd: '500.0'     }],
  ])('formats %p', (input, formats) => {
    const value = d(input);

    expect({
      normal:     value.toString('normal'),
      scientific: value.toString('scientific'),
      raw:        value.toString('raw'),
      xsd:        value.toString('xsd'),
    }).toEqual(formats);
  });

  test('serializes as a normal string', () => {
    expect(JSON.stringify({ price: d('1.50') })).toBe('{"price":"1.50"}');
    expect(`${d('1e3')}`).toBe('1000');
  });

  test.each(['123', '-123.45', '1.00', '123e1', '0.0000001', '0.00'])('round-trips %p through its string forms', (input) => {
    expect({ ...d(d(input).toString('raw')) }).toEqual({ ...d(input) });
    expect({ ...d(d(input).toString('scientific')) }).toEqual({ ...d(input) });
  });
});
