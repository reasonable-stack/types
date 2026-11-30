import { describe, expect, it } from 'bun:test';
import { Date } from './date';
import { DateTime } from './date-time';
import { Duration } from './duration';
import { Time } from './time';

describe('<Type>.compare(a, b)', () => {
  it('compares each type', () => {
    expect(Date.compare(Date.parse('2024-01-01'), Date.parse('2024-01-02'))).toBe(-1);
    expect(Time.compare(Time.parse('12:00'), Time.parse('12:00:00.000'))).toBe(0);
    expect(Duration.compare(Duration.days(2), Duration.hours(36))).toBe(1);
    expect(DateTime.compare(DateTime.parse('2024-01-01T12:00+02:00'), DateTime.parse('2024-01-01T10:00Z'))).toBe(0);
  });

  it('works as an `Array.prototype.sort` comparator', () => {
    const values = [Duration.hours(3), Duration.hours(1), Duration.hours(2)];

    expect(values.sort(Duration.compare).map(String)).toEqual(['PT1H', 'PT2H', 'PT3H']);
    expect(values.sort((a, b) => Duration.compare(b, a)).map(String)).toEqual(['PT3H', 'PT2H', 'PT1H']);
  });

  it('only accepts two values of its own type', () => {
    // type-level only, never called
    const typecheck = () => {
      // @ts-expect-error mixed types are not comparable
      Date.compare(Date.parse('2024-01-01'), Time.parse('12:00'));

      // @ts-expect-error numbers are not supported
      Duration.compare(2, 1);
    };

    expect(typecheck).toBeFunction();
  });
});

describe('<Type>.sort(items)', () => {
  it('sorts each type', () => {
    expect(Date.sort([Date.parse('2024-03-01'), Date.parse('2023-12-31')]).map(String)).toEqual(['2023-12-31', '2024-03-01']);
    expect(Time.sort([Time.parse('12:00'), Time.parse('08:00')]).map(String)).toEqual(['08:00:00.000', '12:00:00.000']);
    expect(Duration.sort([Duration.hours(3), Duration.hours(1)]).map(String)).toEqual(['PT1H', 'PT3H']);
    expect(DateTime.sort([DateTime.parse('2024-01-01T12:00Z'), DateTime.parse('2024-01-01T12:00+02:00')]).map(String)).toEqual([
      '2024-01-01T10:00:00.000Z',
      '2024-01-01T12:00:00.000Z',
    ]);
  });

  it('does not mutate the input', () => {
    const values = [Duration.hours(3), Duration.hours(1)];

    Duration.sort(values);

    expect(values.map(String)).toEqual(['PT3H', 'PT1H']);
  });

  it('returns an empty array for an empty input', () => {
    expect(Date.sort([])).toEqual([]);
  });

  it('only accepts arrays of its own type', () => {
    // type-level only, never called
    const typecheck = () => {
      // @ts-expect-error mixed types are not comparable
      Date.sort([Date.parse('2024-01-01'), Time.parse('12:00')]);

      // @ts-expect-error numbers are not supported
      Duration.sort([2, 1]);
    };

    expect(typecheck).toBeFunction();
  });
});
