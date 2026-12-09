import { describe, expect, test } from 'bun:test';
import { Duration } from './duration.js';
import { Date } from './date.js';

const date = (s: string) => Date.from(s);

describe('new Date', () => {
  test('exposes its components', () => {
    expect({ ...new Date({ year: 2024, month: 2, day: 29 }) }).toMatchObject({ year: 2024, month: 2, day: 29 });
  });

  test.each([
    [{ year: -1,    month: 1,  day: 1  }, 'Invalid year'],
    [{ year: 10000, month: 1,  day: 1  }, 'Invalid year'],
    [{ year: 2024.5, month: 1, day: 1  }, 'Invalid year'],
    [{ year: 2024,  month: 0,  day: 1  }, 'Invalid month'],
    [{ year: 2024,  month: 13, day: 1  }, 'Invalid month'],
    [{ year: 2024,  month: 1,  day: 0  }, 'Invalid day'],
    [{ year: 2024,  month: 1,  day: 32 }, 'Invalid day'],
    [{ year: 2024,  month: 4,  day: 31 }, 'Invalid day'],
    [{ year: 2023,  month: 2,  day: 29 }, 'Invalid day'],
    [{ year: 1900,  month: 2,  day: 29 }, 'Invalid day'],
  ])('throws a RangeError for %p', (components, message) => {
    expect(() => new Date(components)).toThrow(RangeError);
    expect(() => new Date(components)).toThrow(message);
  });

  test.each([
    { year: 2024, month: 2, day: 29 },
    { year: 2000, month: 2, day: 29 },
    { year: 0,    month: 1, day: 1  },
    { year: 9999, month: 12, day: 31 },
  ])('accepts %p', (components) => {
    expect(() => new Date(components)).not.toThrow();
  });
});

describe('Date.from (strings)', () => {
  test.each([
    ['2024-02-29', { year: 2024, month: 2,  day: 29 }],
    ['0000-01-01', { year: 0,    month: 1,  day: 1  }],
    ['9999-12-31', { year: 9999, month: 12, day: 31 }],
  ])('parses %p', (input, expected) => {
    expect({ ...date(input) }).toMatchObject(expected);
  });

  test.each([
    '', '2024', '2024-02', '24-02-29', '2024-2-29', '2024-02-29T00:00:00Z', ' 2024-02-29', '2024/02/29', '+2024-02-29',
  ])('rejects the malformed %p with a SyntaxError', (input) => {
    expect(() => Date.from(input)).toThrow(SyntaxError);
  });

  test.each(['2023-02-29', '2024-04-31', '2024-13-01', '2024-00-10', '2024-01-00'])('rejects the impossible %p with a RangeError', (input) => {
    expect(() => Date.from(input)).toThrow(RangeError);
  });
});

describe('Date.from', () => {
  test.each([
    [0,                   '1970-01-01'],
    [-1,                  '1969-12-31'],
    [86_399_999,          '1970-01-01'],
    [86_400_000,          '1970-01-02'],
    [-62_167_219_200_000, '0000-01-01'],
    [253_402_300_799_999, '9999-12-31'],
  ])('reads the epoch %p, and its native Date, as %p', (epoch, expected) => {
    expect(Date.from(epoch).toString()).toBe(expected);
    expect(Date.from(new globalThis.Date(epoch)).toString()).toBe(expected);
  });

  test('rejects components', () => {
    // @ts-expect-error that's what the constructor is for
    expect(() => Date.from({ year: 2024, month: 2, day: 29 })).toThrow(RangeError);
  });

  test('returns dates as is', () => {
    const value = Date.today();

    expect(Date.from(value)).toBe(value);
  });

  test.each([NaN, Infinity, -Infinity, 0.5, new globalThis.Date(NaN)])('rejects %p with a RangeError', (value) => {
    expect(() => Date.from(value)).toThrow(RangeError);
  });

  test.each([-62_167_219_200_001, 253_402_300_800_000])('rejects the out-of-range epoch %p with a RangeError', (epoch) => {
    expect(() => Date.from(epoch)).toThrow(RangeError);
  });
});

describe('Date.today', () => {
  test('matches the native UTC date', () => {
    const now = new globalThis.Date();

    expect(Date.today().toString()).toBe(now.toISOString().slice(0, 10));
  });
});

describe('Date#toString', () => {
  test.each([
    [{ year: 2024, month: 2, day: 9 }, '2024-02-09'],
    [{ year: 7,    month: 1, day: 1 }, '0007-01-01'],
  ])('formats %p as %p', (components, expected) => {
    const value = new Date(components);

    expect(value.toString()).toBe(expected);
    expect(JSON.stringify(value)).toBe(JSON.stringify(expected));
  });
});

describe('Date#add / Date#sub', () => {
  test.each([
    ['2024-02-28', Duration.days(1),    '2024-02-29'],
    ['2023-02-28', Duration.days(1),    '2023-03-01'],
    ['2024-12-31', Duration.days(1),    '2025-01-01'],
    ['2024-01-01', Duration.days(366),  '2025-01-01'],
    ['2024-03-01', Duration.days(-1),   '2024-02-29'],
    ['2024-01-01', Duration.hours(47),  '2024-01-02'],
    ['2024-01-01', Duration.hours(-47), '2023-12-31'],
    ['2024-01-01', Duration.hours(23),  '2024-01-01'],
  ])('%p + %p = %p', (from, duration, expected) => {
    expect(date(from).add(duration).toString()).toBe(expected);
    expect(date(expected).sub(Duration.days(duration.days)).toString()).toBe(from);
  });

  test('throws a RangeError when leaving the 0000..9999 range', () => {
    expect(() => date('9999-12-31').add(Duration.days(1))).toThrow(RangeError);
    expect(() => date('0000-01-01').sub(Duration.days(1))).toThrow(RangeError);
  });
});

describe('Date#diff', () => {
  test.each([
    ['2024-01-01', '2024-01-01', 0],
    ['2024-01-01', '2025-01-01', 366],
    ['2025-01-01', '2024-01-01', -366],
    ['0000-01-01', '9999-12-31', 3_652_424],
  ])('%p -> %p is %p days', (a, b, days) => {
    expect(date(a).diff(date(b)).days).toBe(days);
  });
});

describe('Date#compare / Date.sort / Date.min / Date.max', () => {
  const values = ['2024-03-01', '1999-12-31', '2024-02-29', '2024-03-01'].map(date);

  test('compare', () => {
    expect(date('2024-02-29').compare(date('2024-03-01'))).toBe(-1);
    expect(date('2024-03-01').compare(date('2024-02-29'))).toBe(1);
    expect(date('2024-03-01').compare(date('2024-03-01'))).toBe(0);
  });

  test('sort', () => {
    expect(Date.sort([...values]).map(String)).toEqual(['1999-12-31', '2024-02-29', '2024-03-01', '2024-03-01']);
  });

  test('min / max', () => {
    expect(String(Date.min(values))).toBe('1999-12-31');
    expect(String(Date.max(values))).toBe('2024-03-01');
  });

  test('min / max of an empty list', () => {
    expect(() => Date.min([])).toThrow(RangeError);
    expect(() => Date.max([])).toThrow(RangeError);
  });
});

describe('Date#beginningOf / Date#endOf', () => {
  test.each([
    ['2024-02-15', 'year',  '2024-01-01', '2024-12-31'],
    ['2024-02-15', 'month', '2024-02-01', '2024-02-29'],
    ['2023-02-15', 'month', '2023-02-01', '2023-02-28'],
    ['2024-04-30', 'month', '2024-04-01', '2024-04-30'],
    ['2024-12-01', 'month', '2024-12-01', '2024-12-31'],
  ] as const)('%p of %p is %p..%p', (from, unit, beginning, end) => {
    expect(date(from).beginningOf(unit).toString()).toBe(beginning);
    expect(date(from).endOf(unit).toString()).toBe(end);
  });
});

describe('calendar arithmetic', () => {
  test('agrees with the native Date on every day from 0000-01-01 to 9999-12-31', () => {
    const native = new globalThis.Date(0);
    native.setUTCFullYear(0, 0, 1);

    const first = date('0000-01-01');
    const count = first.diff(date('9999-12-31')).days;
    let mismatches = 0;

    for (let n = 0; n <= count; n += 1) {
      const expected = native.toISOString().slice(0, 10);
      const actual   = first.add(Duration.days(n)).toString();

      if (actual !== expected) mismatches += 1;

      native.setUTCDate(native.getUTCDate() + 1);
    }

    expect(mismatches).toBe(0);
  });
});
