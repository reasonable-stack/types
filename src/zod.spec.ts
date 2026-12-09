import { describe, expect, test } from 'bun:test';
import { DateTime } from './datetime.js';
import { Duration } from './duration.js';
import { Decimal } from './decimal.js';
import { Date } from './date.js';
import { Time } from './time.js';
import * as z from './zod.js';

const cases = [
  ['date',     Date.from('2024-02-29'),               '2024-02-29'],
  ['datetime', DateTime.from('2024-02-29T13:45:30Z'), '2024-02-29T13:45:30Z'],
  ['decimal',  Decimal.from('12.30'),                 '12.30'],
  ['duration', Duration.from('PT1H'),                 'PT1H'],
  ['time',     Time.from('13:45:30'),                 '13:45:30'],
] as const;

describe('z', () => {
  test.each(cases)('z.%s takes instances alone', (name, value, string) => {
    expect(z[name]().parse(value) as unknown).toBe(value);
    expect(z[name]().safeParse(string).success).toBe(false);
  });

  test.each(cases)('z.coerce.%s also takes strings', (name, value, string) => {
    expect(z.coerce[name]().parse(value) as unknown).toBe(value);
    expect(z.coerce[name]().parse(string) as unknown).toEqual(value);
    expect(z.coerce[name]().safeParse('nope').success).toBe(false);
    expect(z.coerce[name]().safeParse(null).success).toBe(false);
  });

  test.each([12.3, 12n])('z.coerce.decimal also takes %p', (value) => {
    expect(z.coerce.decimal().parse(value)).toEqual(Decimal.from(value));
  });

  test('z.coerce.decimal refuses what isn\'t a number', () => {
    expect(z.coerce.decimal().safeParse(Number.NaN).success).toBe(false);
    expect(z.coerce.decimal().safeParse(Infinity).success).toBe(false);
  });

  test('has everything else zod has', () => {
    const Person: z.ZodType<{ name: string }> = z.object({ name: z.string() });
    const person: z.infer<typeof Person> = Person.parse({ name: 'Jane' });

    expect(person).toEqual({ name: 'Jane' });
    expect(z.coerce.number().parse('1')).toBe(1);
    expect(Person.safeParse({ }).error).toBeInstanceOf(z.ZodError);
  });
});
