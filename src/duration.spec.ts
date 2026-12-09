import { describe, expect, test } from 'bun:test';
import { Duration } from './duration.js';

describe('new Duration', () => {
  test.each([
    { days: NaN },
    { hours: Infinity },
    { minutes: -Infinity },
    { seconds: 1, milliseconds: NaN },
    { days: Infinity, hours: -Infinity },
  ])('rejects %p with a RangeError', (components) => {
    expect(() => new Duration(components)).toThrow(RangeError);
  });

  test.each(['days', 'hours', 'minutes', 'seconds', 'milliseconds'] as const)('rejects a non-finite %p from its shorthand', (unit) => {
    expect(() => Duration[unit](NaN)).toThrow(RangeError);
    expect(() => Duration[unit](Infinity)).toThrow(RangeError);
  });
});

describe('Duration.from (strings)', () => {
  test.each([
    ['P1D',              { days: 1, hours: 0, minutes: 0, seconds: 0, milliseconds: 0 }],
    ['PT2H',             { days: 0, hours: 2, minutes: 0, seconds: 0, milliseconds: 0 }],
    ['PT3M',             { days: 0, hours: 0, minutes: 3, seconds: 0, milliseconds: 0 }],
    ['PT4S',             { days: 0, hours: 0, minutes: 0, seconds: 4, milliseconds: 0 }],
    ['PT0.5S',           { days: 0, hours: 0, minutes: 0, seconds: 0, milliseconds: 500 }],
    ['PT0,05S',          { days: 0, hours: 0, minutes: 0, seconds: 0, milliseconds: 50 }],
    ['P1DT2H3M4.567S',   { days: 1, hours: 2, minutes: 3, seconds: 4, milliseconds: 567 }],
    ['PT90M',            { days: 0, hours: 1, minutes: 30, seconds: 0, milliseconds: 0 }],
    ['PT36H',            { days: 1, hours: 12, minutes: 0, seconds: 0, milliseconds: 0 }],
    ['+PT1S',            { days: 0, hours: 0, minutes: 0, seconds: 1, milliseconds: 0 }],
    ['-P1DT1S',          { days: -1, hours: 0, minutes: 0, seconds: -1, milliseconds: 0 }],
    ['PT0S',             { days: 0, hours: 0, minutes: 0, seconds: 0, milliseconds: 0 }],
  ])('parses %p', (input, expected) => {
    expect({ ...Duration.from(input) }).toMatchObject(expected);
  });

  test.each([
    '', 'P', 'PT', 'P1DT', 'P1Y', 'P1M', 'P1W', 'PT1.5H', 'PT-1S', '1D', 'P1D ', 'pt1s', 'PT1S2M',
  ])('rejects %p', (input) => {
    expect(() => Duration.from(input)).toThrow(SyntaxError);
  });
});

describe('Duration.from', () => {
  test.each([
    [0,       'PT0S'],
    [90_000,  'PT1M30S'],
    [-61_000, '-PT1M1S'],
    [1.9,     'PT0.001S'],
  ])('reads %p milliseconds as %p', (value, expected) => {
    expect(Duration.from(value).toString()).toBe(expected);
  });

  test('rejects components', () => {
    // @ts-expect-error that's what the constructor is for
    expect(() => Duration.from({ hours: 36, minutes: 5 })).toThrow(RangeError);
  });

  test('returns durations as is', () => {
    const value = Duration.hours(1);

    expect(Duration.from(value)).toBe(value);
  });

  test.each([NaN, Infinity, -Infinity])('rejects %p with a RangeError', (value) => {
    expect(() => Duration.from(value)).toThrow(RangeError);
  });
});

describe('Duration#toString', () => {
  test.each([
    [new Duration({}),                                         'PT0S'],
    [Duration.days(2),                                         'P2D'],
    [Duration.hours(36),                                       'P1DT12H'],
    [Duration.minutes(90),                                     'PT1H30M'],
    [Duration.milliseconds(500),                               'PT0.5S'],
    [Duration.milliseconds(50),                                'PT0.05S'],
    [Duration.milliseconds(5),                                 'PT0.005S'],
    [Duration.milliseconds(1_234),                             'PT1.234S'],
    [new Duration({ days: 1, minutes: 1 }),                    'P1DT1M'],
    [Duration.seconds(-61),                                    '-PT1M1S'],
    [Duration.days(1).sub(Duration.days(3)),                   '-P2D'],
  ])('formats %p as %p', (interval, expected) => {
    expect(interval.toString()).toBe(expected);
    expect(JSON.stringify(interval)).toBe(JSON.stringify(expected));
  });

  test.each(['P1DT2H3M4.567S', '-PT1M1S', 'PT0.05S', 'PT0S'])('round-trips %p', (input) => {
    expect(Duration.from(input).toString()).toBe(input);
  });
});
