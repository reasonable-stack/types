import { describe, expect, test } from 'bun:test';
import { DateTime } from './datetime.js';
import { Duration } from './duration.js';
import { Date } from './date.js';
import { Time } from './time.js';

const dt = (s: string) => DateTime.from(s);

describe('new DateTime', () => {
  test('exposes its components', () => {
    expect({ ...new DateTime({ year: 2024, month: 2, day: 29, hour: 13, minute: 45, second: 30, millisecond: 250 }) })
      .toMatchObject({ year: 2024, month: 2, day: 29, hour: 13, minute: 45, second: 30, millisecond: 250 });
  });

  test('exposes its epoch in milliseconds', () => {
    expect(new DateTime({ year: 2024, month: 2, day: 29, hour: 13, minute: 45, second: 30, millisecond: 250 }).epoch)
      .toBe(1_709_214_330_250);
  });

  test('defaults second and millisecond to zero', () => {
    expect({ ...new DateTime({ year: 2024, month: 2, day: 29, hour: 13, minute: 45 }) })
      .toMatchObject({ second: 0, millisecond: 0 });
  });

  test.each([
    [{ year: 2023, month: 2,  day: 29, hour: 0,  minute: 0  }, 'Invalid day'],
    [{ year: 2024, month: 13, day: 1,  hour: 0,  minute: 0  }, 'Invalid month'],
    [{ year: 2024, month: 1,  day: 1,  hour: 24, minute: 0  }, 'Invalid hour'],
    [{ year: 2024, month: 1,  day: 1,  hour: 0,  minute: 60 }, 'Invalid minute'],
  ])('throws a RangeError for %p', (components, message) => {
    expect(() => new DateTime(components)).toThrow(RangeError);
    expect(() => new DateTime(components)).toThrow(message);
  });
});

describe('DateTime.from (strings)', () => {
  test.each([
    ['2024-02-29T13:45Z',              '2024-02-29T13:45:00.000Z'],
    ['2024-02-29T13:45:30Z',           '2024-02-29T13:45:30.000Z'],
    ['2024-02-29T13:45:30.25Z',        '2024-02-29T13:45:30.250Z'],
    ['2024-02-29T13:45:30,25Z',        '2024-02-29T13:45:30.250Z'],
    ['2024-02-29T13:45:30+00:00',      '2024-02-29T13:45:30.000Z'],
    ['2024-02-29T13:45:30-00:00',      '2024-02-29T13:45:30.000Z'],
    ['2024-02-29T13:45:30+02:00',      '2024-02-29T11:45:30.000Z'],
    ['2024-02-29T13:45:30-03:30',      '2024-02-29T17:15:30.000Z'],
    ['2024-02-29T01:00:00+02:00',      '2024-02-28T23:00:00.000Z'],
    ['2024-12-31T23:00:00-02:00',      '2025-01-01T01:00:00.000Z'],
    ['0000-01-01T00:00:00Z',           '0000-01-01T00:00:00.000Z'],
    ['9999-12-31T23:59:59.999Z',       '9999-12-31T23:59:59.999Z'],
  ])('parses %p as %p', (input, expected) => {
    expect(dt(input).toString()).toBe(expected);
  });

  test.each([
    '', '2024-02-29', '2024-02-29T13:45', '2024-02-29 13:45Z', '2024-02-29t13:45z', '2024-02-29T13Z',
    '2024-02-29T13:45:30.1234Z', '2024-02-29T13:45+02', '2024-02-29T13:45+0200', '24-02-29T13:45Z', ' 2024-02-29T13:45Z',
  ])('rejects the malformed %p with a SyntaxError', (input) => {
    expect(() => DateTime.from(input)).toThrow(SyntaxError);
  });

  test.each([
    '2023-02-29T00:00Z',
    '2024-01-01T24:00Z',
    '2024-01-01T00:00+24:00',
    '2024-01-01T00:00+00:60',
    '0000-01-01T00:00:00+00:01',
    '9999-12-31T23:59:59.999-00:01',
  ])('rejects the impossible or out-of-range %p with a RangeError', (input) => {
    expect(() => DateTime.from(input)).toThrow(RangeError);
  });
});

describe('DateTime.from', () => {
  test.each([
    [0,                   '1970-01-01T00:00:00.000Z'],
    [-1,                  '1969-12-31T23:59:59.999Z'],
    [1_709_214_330_250,   '2024-02-29T13:45:30.250Z'],
    [-62_167_219_200_000, '0000-01-01T00:00:00.000Z'],
    [253_402_300_799_999, '9999-12-31T23:59:59.999Z'],
  ])('reads the epoch %p, and its native Date, as %p', (epoch, expected) => {
    expect(DateTime.from(epoch).toString()).toBe(expected);
    expect(DateTime.from(new globalThis.Date(epoch)).toString()).toBe(expected);
  });

  test.each([0, -1, 1_709_214_330_250, -62_167_219_200_000, 253_402_300_799_999])('round-trips the epoch %p through `epoch`', (epoch) => {
    expect(DateTime.from(epoch).epoch).toBe(epoch);
  });

  test('rejects components', () => {
    // @ts-expect-error that's what the constructor is for
    expect(() => DateTime.from({ year: 2024, month: 2, day: 29, hour: 13, minute: 45 })).toThrow(RangeError);
  });

  test('returns date-times as is', () => {
    const value = DateTime.now();

    expect(DateTime.from(value)).toBe(value);
  });

  test.each([NaN, Infinity, -Infinity, 0.5, new globalThis.Date(NaN)])('rejects %p with a RangeError', (value) => {
    expect(() => DateTime.from(value)).toThrow(RangeError);
  });

  test.each([-62_167_219_200_001, 253_402_300_800_000])('rejects the out-of-range epoch %p with a RangeError', (epoch) => {
    expect(() => DateTime.from(epoch)).toThrow(RangeError);
  });
});

describe('DateTime.now', () => {
  test('falls between two readings of the native clock', () => {
    const before = dt(new globalThis.Date().toISOString());
    const now    = DateTime.now();
    const after  = dt(new globalThis.Date().toISOString());

    expect(now.compare(before)).toBeGreaterThanOrEqual(0);
    expect(now.compare(after)).toBeLessThanOrEqual(0);
  });
});

describe('DateTime#toString', () => {
  test('is used by toJSON', () => {
    const value = dt('2024-02-29T13:45:30.5Z');

    expect(value.toString()).toBe('2024-02-29T13:45:30.500Z');
    expect(JSON.stringify(value)).toBe('"2024-02-29T13:45:30.500Z"');
  });
});

describe('DateTime#toDate / DateTime#toTime', () => {
  test('split the instant into its UTC date and time', () => {
    const value = dt('2024-02-29T23:30:00-03:00');

    expect(value.toDate()).toBeInstanceOf(Date);
    expect(value.toTime()).toBeInstanceOf(Time);
    expect(value.toDate().toString()).toBe('2024-03-01');
    expect(value.toTime().toString()).toBe('02:30:00.000');
  });
});

describe('DateTime#add / DateTime#sub', () => {
  test.each([
    ['2024-02-28T23:00:00.000Z', Duration.hours(1),         '2024-02-29T00:00:00.000Z'],
    ['2024-12-31T23:59:59.999Z', Duration.milliseconds(1),  '2025-01-01T00:00:00.000Z'],
    ['2024-03-01T00:00:00.000Z', Duration.milliseconds(-1), '2024-02-29T23:59:59.999Z'],
    ['2024-01-01T12:00:00.000Z', Duration.days(366),        '2025-01-01T12:00:00.000Z'],
    ['2024-01-01T12:00:00.000Z', new Duration({ days: 1, hours: 2, minutes: 3, seconds: 4, milliseconds: 5 }), '2024-01-02T14:03:04.005Z'],
  ])('%p + %p = %p', (from, duration, expected) => {
    expect(dt(from).add(duration).toString()).toBe(expected);
    expect(dt(expected).sub(duration).toString()).toBe(from);
  });

  test('throws a RangeError when leaving the supported range', () => {
    expect(() => dt('9999-12-31T23:59:59.999Z').add(Duration.milliseconds(1))).toThrow(RangeError);
    expect(() => dt('0000-01-01T00:00:00Z').sub(Duration.milliseconds(1))).toThrow(RangeError);
  });
});

describe('DateTime#diff', () => {
  test.each([
    ['2024-01-01T00:00Z', '2024-01-01T00:00Z',          'PT0S'],
    ['2024-01-01T00:00Z', '2024-01-02T01:30Z',          'P1DT1H30M'],
    ['2024-01-02T01:30Z', '2024-01-01T00:00Z',          '-P1DT1H30M'],
    ['2024-01-01T00:00Z', '2024-01-01T00:00:00.001Z',   'PT0.001S'],
    ['2024-01-01T02:00+02:00', '2024-01-01T00:00Z',     'PT0S'],
  ])('%p -> %p is %p', (a, b, expected) => {
    expect(dt(a).diff(dt(b)).toString()).toBe(expected);
  });
});

describe('DateTime#compare / DateTime.sort / DateTime.min / DateTime.max', () => {
  const values = ['2024-01-01T12:00Z', '2024-01-01T13:00+02:00', '1999-12-31T23:59:59.999Z', '2024-01-01T12:00:00.001Z'].map(dt);

  test('compare uses the instant, not the written offset', () => {
    expect(dt('2024-01-01T12:00+02:00').compare(dt('2024-01-01T10:00Z'))).toBe(0);
    expect(dt('2024-01-01T12:00+02:00').compare(dt('2024-01-01T11:00Z'))).toBe(-1);
    expect(dt('2024-01-01T12:00-02:00').compare(dt('2024-01-01T13:00Z'))).toBe(1);
  });

  test('sort', () => {
    expect(DateTime.sort([...values]).map(String)).toEqual([
      '1999-12-31T23:59:59.999Z',
      '2024-01-01T11:00:00.000Z',
      '2024-01-01T12:00:00.000Z',
      '2024-01-01T12:00:00.001Z',
    ]);
  });

  test('min / max', () => {
    expect(String(DateTime.min(values))).toBe('1999-12-31T23:59:59.999Z');
    expect(String(DateTime.max(values))).toBe('2024-01-01T12:00:00.001Z');
  });

  test('min / max of an empty list', () => {
    expect(() => DateTime.min([])).toThrow(RangeError);
    expect(() => DateTime.max([])).toThrow(RangeError);
  });
});

describe('DateTime#beginningOf / DateTime#endOf', () => {
  test.each([
    ['year',   '2024-01-01T00:00:00.000Z', '2024-12-31T23:59:59.999Z'],
    ['month',  '2024-02-01T00:00:00.000Z', '2024-02-29T23:59:59.999Z'],
    ['day',    '2024-02-15T00:00:00.000Z', '2024-02-15T23:59:59.999Z'],
    ['hour',   '2024-02-15T13:00:00.000Z', '2024-02-15T13:59:59.999Z'],
    ['minute', '2024-02-15T13:45:00.000Z', '2024-02-15T13:45:59.999Z'],
    ['second', '2024-02-15T13:45:30.000Z', '2024-02-15T13:45:30.999Z'],
  ] as const)('%p is %p..%p', (unit, beginning, end) => {
    const value = dt('2024-02-15T13:45:30.25Z');

    expect(value.beginningOf(unit).toString()).toBe(beginning);
    expect(value.endOf(unit).toString()).toBe(end);
  });
});

describe('epoch arithmetic', () => {
  test('agrees with the native Date across the whole supported range', () => {
    const first = dt('0000-01-01T00:00:00Z');
    const span  = first.diff(dt('9999-12-31T23:59:59.999Z'));
    const total = span.days * 86_400_000 + span.hours * 3_600_000 + span.minutes * 60_000 + span.seconds * 1_000 + span.milliseconds;
    const step  = Math.floor(total / 200_000) + 7; // odd stride so every component varies
    const native = new globalThis.Date(0);
    native.setUTCFullYear(0, 0, 1);
    let mismatches = 0;

    for (let n = 0; n <= total; n += step) {
      const expected = new globalThis.Date(native.getTime() + n).toISOString();
      const actual   = first.add(Duration.milliseconds(n));

      if (actual.compare(dt(expected)) !== 0) mismatches += 1;
    }

    expect(mismatches).toBe(0);
  });
});
