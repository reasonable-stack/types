import { describe, expect, it } from 'bun:test';
import { Date } from './date';
import { DateTime } from './date-time';
import { Decimal } from './decimal';
import { Duration } from './duration';
import { compare, days, hours, milliseconds, minutes, nowUTC, seconds, sort, todayUTC } from './helpers';
import { Time } from './time';

describe('shortcuts', () => {
  it('build durations', () => {
    expect(days(2).toString()).toBe('P2D');
    expect(hours(1.5).toString()).toBe('PT1H30M');
    expect(minutes(5).toString()).toBe('PT5M');
    expect(seconds(30).toString()).toBe('PT30S');
    expect(milliseconds(250).toString()).toBe('PT0.25S');
  });

  it('read the current instant and date in UTC', () => {
    const before = DateTime.nowUTC();
    const now = nowUTC();
    const after = DateTime.nowUTC();

    expect(now).toBeInstanceOf(DateTime);
    expect([before.compare(now), now.compare(after)]).not.toContain(1);
    expect(todayUTC()).toBeInstanceOf(Date);
    expect([after.date().compare(todayUTC()), todayUTC().compare(DateTime.nowUTC().date())]).not.toContain(1);
  });
});

describe('compare(a, b)', () => {
  it('compares each type', () => {
    expect(compare(Date.parse('2024-01-01'), Date.parse('2024-01-02'))).toBe(-1);
    expect(compare(Time.parse('12:00'), Time.parse('12:00:00.000'))).toBe(0);
    expect(compare(Duration.days(2), Duration.hours(36))).toBe(1);
    expect(compare(DateTime.parse('2024-01-01T12:00+02:00'), DateTime.parse('2024-01-01T10:00Z'))).toBe(0);
    expect(compare(Decimal.parse('1.0'), Decimal.parse('1.00'))).toBe(0);
  });

  it('works as an `Array.prototype.sort` comparator', () => {
    const values = [Duration.hours(3), Duration.hours(1), Duration.hours(2)];

    expect(values.sort(compare).map(String)).toEqual(['PT1H', 'PT2H', 'PT3H']);
    expect(values.sort((a, b) => compare(b, a)).map(String)).toEqual(['PT3H', 'PT2H', 'PT1H']);
  });

  it('only accepts two values of the same supported type', () => {
    // type-level only, never called
    const typecheck = () => {
      // @ts-expect-error mixed types are not comparable
      compare(Date.parse('2024-01-01'), Time.parse('12:00'));

      // @ts-expect-error mixed types are not comparable
      compare(Decimal.parse('1'), Duration.hours(1));

      // @ts-expect-error numbers are not supported
      compare(2, 1);
    };

    expect(typecheck).toBeFunction();
  });
});

describe('sort(items)', () => {
  it('sorts each type', () => {
    expect(sort([Date.parse('2024-03-01'), Date.parse('2023-12-31')]).map(String)).toEqual(['2023-12-31', '2024-03-01']);
    expect(sort([Time.parse('12:00'), Time.parse('08:00')]).map(String)).toEqual(['08:00:00.000', '12:00:00.000']);
    expect(sort([Duration.hours(3), Duration.hours(1)]).map(String)).toEqual(['PT1H', 'PT3H']);
    expect(sort([Decimal.parse('2.5'), Decimal.parse('-1')]).map(String)).toEqual(['-1', '2.5']);
    expect(sort([DateTime.parse('2024-01-01T12:00Z'), DateTime.parse('2024-01-01T12:00+02:00')]).map(String)).toEqual([
      '2024-01-01T10:00:00.000Z',
      '2024-01-01T12:00:00.000Z',
    ]);
  });

  it('does not mutate the input', () => {
    const values = [Duration.hours(3), Duration.hours(1)];

    sort(values);

    expect(values.map(String)).toEqual(['PT3H', 'PT1H']);
  });

  it('returns an empty array for an empty input', () => {
    const empty: Date[] = [];

    expect(sort(empty)).toEqual([]);
  });

  it('only accepts arrays of a single supported type', () => {
    // type-level only, never called
    const typecheck = () => {
      // @ts-expect-error mixed types are not comparable
      sort([Date.parse('2024-01-01'), Time.parse('12:00')]);

      // @ts-expect-error numbers are not supported
      sort([2, 1]);
    };

    expect(typecheck).toBeFunction();
  });
});
