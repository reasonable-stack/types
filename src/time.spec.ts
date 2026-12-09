import { describe, expect, test } from 'bun:test';
import { Duration } from './duration.js';
import { Time } from './time.js';

const time = (s: string) => Time.from(s);

describe('new Time', () => {
  test('exposes its components', () => {
    expect({ ...new Time({ hour: 13, minute: 45, second: 30, millisecond: 250 }) })
      .toMatchObject({ hour: 13, minute: 45, second: 30, millisecond: 250 });
  });

  test('defaults second and millisecond to zero', () => {
    expect({ ...new Time({ hour: 13, minute: 45 }) })
      .toMatchObject({ hour: 13, minute: 45, second: 0, millisecond: 0 });
  });

  test.each([
    [{ hour: -1,  minute: 0                                }, 'Invalid hour'],
    [{ hour: 24,  minute: 0                                }, 'Invalid hour'],
    [{ hour: 1.5, minute: 0                                }, 'Invalid hour'],
    [{ hour: 0,   minute: -1                               }, 'Invalid minute'],
    [{ hour: 0,   minute: 60                               }, 'Invalid minute'],
    [{ hour: 0,   minute: 0,  second: 60                   }, 'Invalid second'],
    [{ hour: 0,   minute: 0,  second: 0,  millisecond: 1000 }, 'Invalid millisecond'],
    [{ hour: 0,   minute: 0,  second: 0,  millisecond: 0.5  }, 'Invalid millisecond'],
  ])('throws a RangeError for %p', (components, message) => {
    expect(() => new Time(components)).toThrow(RangeError);
    expect(() => new Time(components)).toThrow(message);
  });
});

describe('Time.from (strings)', () => {
  test.each([
    ['00:00',        { hour: 0,  minute: 0,  second: 0,  millisecond: 0   }],
    ['13:45',        { hour: 13, minute: 45, second: 0,  millisecond: 0   }],
    ['13:45:30',     { hour: 13, minute: 45, second: 30, millisecond: 0   }],
    ['13:45:30.5',   { hour: 13, minute: 45, second: 30, millisecond: 500 }],
    ['13:45:30.05',  { hour: 13, minute: 45, second: 30, millisecond: 50  }],
    ['13:45:30.005', { hour: 13, minute: 45, second: 30, millisecond: 5   }],
    ['13:45:30,25',  { hour: 13, minute: 45, second: 30, millisecond: 250 }],
    ['23:59:59.999', { hour: 23, minute: 59, second: 59, millisecond: 999 }],
  ])('parses %p', (input, expected) => {
    expect({ ...time(input) }).toMatchObject(expected);
  });

  test.each([
    '', '13', '1:45', '13:4', '1345', '13:45:3', '13:45:30.', '13:45:30.1234', '13:45Z', '13:45:30+02:00',
    'T13:45', ' 13:45', '13.45',
  ])('rejects the malformed %p with a SyntaxError', (input) => {
    expect(() => Time.from(input)).toThrow(SyntaxError);
  });

  test.each(['24:00', '12:60', '12:00:60'])('rejects the impossible %p with a RangeError', (input) => {
    expect(() => Time.from(input)).toThrow(RangeError);
  });
});

describe('Time.from', () => {
  test.each([
    [0,                 '00:00:00.000'],
    [-1,                '23:59:59.999'],
    [49_530_250,        '13:45:30.250'],
    [86_400_000,        '00:00:00.000'],
    [1_709_214_330_250, '13:45:30.250'],
  ])('reads the epoch %p, and its native Date, as %p', (epoch, expected) => {
    expect(Time.from(epoch).toString()).toBe(expected);
    expect(Time.from(new globalThis.Date(epoch)).toString()).toBe(expected);
  });

  test('rejects components', () => {
    // @ts-expect-error that's what the constructor is for
    expect(() => Time.from({ hour: 13, minute: 45 })).toThrow(RangeError);
  });

  test('returns times as is', () => {
    const value = Time.now();

    expect(Time.from(value)).toBe(value);
  });

  test.each([NaN, Infinity, -Infinity, 0.5, new globalThis.Date(NaN)])('rejects %p with a RangeError', (value) => {
    expect(() => Time.from(value)).toThrow(RangeError);
  });
});

describe('Time.now', () => {
  test('falls between two readings of the native UTC clock', () => {
    const native = () => time(new globalThis.Date().toISOString().slice(11, 23));
    const before = native();
    const now    = Time.now();
    const after  = native();

    // Tolerate the run crossing midnight.
    expect(after.compare(before) === -1 || (now.compare(before) >= 0 && now.compare(after) <= 0)).toBe(true);
  });
});

describe('Time#toString', () => {
  test.each([
    [{ hour: 0,  minute: 0                                }, '00:00:00.000'],
    [{ hour: 9,  minute: 5,  second: 7                    }, '09:05:07.000'],
    [{ hour: 13, minute: 45, second: 30, millisecond: 500 }, '13:45:30.500'],
    [{ hour: 13, minute: 45, second: 30, millisecond: 50  }, '13:45:30.050'],
    [{ hour: 13, minute: 45, second: 30, millisecond: 5   }, '13:45:30.005'],
    [{ hour: 13, minute: 45, second: 30, millisecond: 120 }, '13:45:30.120'],
  ])('formats %p as %p', (components, expected) => {
    const value = new Time(components);

    expect(value.toString()).toBe(expected);
    expect(JSON.stringify(value)).toBe(JSON.stringify(expected));
  });
});

describe('Time#add / Time#sub', () => {
  test.each([
    ['10:00',        Duration.minutes(90),      '11:30:00.000'],
    ['23:00',        Duration.hours(2),         '01:00:00.000'],
    ['00:30',        Duration.hours(-1),        '23:30:00.000'],
    ['12:00',        Duration.days(3),          '12:00:00.000'],
    ['12:00',        Duration.hours(49),        '13:00:00.000'],
    ['23:59:59.999', Duration.milliseconds(1),  '00:00:00.000'],
    ['12:00',        Duration.milliseconds(-1), '11:59:59.999'],
  ])('%p + %p = %p', (from, duration, expected) => {
    expect(time(from).add(duration).toString()).toBe(expected);
    expect(time(expected).sub(duration).compare(time(from))).toBe(0);
  });
});

describe('Time#diff', () => {
  test.each([
    ['10:00', '10:00',        'PT0S'],
    ['10:00', '11:30',        'PT1H30M'],
    ['11:30', '10:00',        '-PT1H30M'],
    ['00:00', '23:59:59.999', 'PT23H59M59.999S'],
  ])('%p -> %p is %p', (a, b, expected) => {
    expect(time(a).diff(time(b)).toString()).toBe(expected);
  });
});

describe('Time#compare / Time.sort / Time.min / Time.max', () => {
  const values = ['12:00', '00:00:00.001', '23:59', '12:00'].map(time);

  test('compare', () => {
    expect(time('12:00').compare(time('12:00:00.001'))).toBe(-1);
    expect(time('12:00:00.001').compare(time('12:00'))).toBe(1);
    expect(time('12:00').compare(time('12:00:00'))).toBe(0);
  });

  test('sort', () => {
    expect(Time.sort([...values]).map(String)).toEqual(['00:00:00.001', '12:00:00.000', '12:00:00.000', '23:59:00.000']);
  });

  test('min / max', () => {
    expect(String(Time.min(values))).toBe('00:00:00.001');
    expect(String(Time.max(values))).toBe('23:59:00.000');
  });

  test('min / max of an empty list', () => {
    expect(() => Time.min([])).toThrow(RangeError);
    expect(() => Time.max([])).toThrow(RangeError);
  });
});

describe('Time#beginningOf / Time#endOf', () => {
  test.each([
    ['13:45:30.250', 'hour',   '13:00:00.000', '13:59:59.999'],
    ['13:45:30.250', 'minute', '13:45:00.000', '13:45:59.999'],
    ['13:45:30.250', 'second', '13:45:30.000', '13:45:30.999'],
  ] as const)('%p of %p is %p..%p', (from, unit, beginning, end) => {
    expect(time(from).beginningOf(unit).toString()).toBe(beginning);
    expect(time(from).endOf(unit).toString()).toBe(end);
  });
});

describe('round-trip', () => {
  test('every second of the day survives format -> parse and agrees with the native Date', () => {
    let mismatches = 0;

    for (let s = 0; s < 86_400; s += 1) {
      const native   = new globalThis.Date(s * 1_000 + (s % 1_000)).toISOString().slice(11, 23);
      const value    = time('00:00').add(Duration.milliseconds(s * 1_000 + (s % 1_000)));
      const reparsed = time(value.toString());

      if (reparsed.compare(value) !== 0 || reparsed.compare(time(native)) !== 0) mismatches += 1;
    }

    expect(mismatches).toBe(0);
  });
});
