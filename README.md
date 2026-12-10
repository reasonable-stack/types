# @reasonable-stack/types

A reasonably good collection of value types for TypeScript.

| type       | represents                                   | example                    |
| :--------- | :------------------------------------------- | :------------------------- |
| `Decimal`  | an exact decimal number, of any precision    | `-123.45`                  |
| `Date`     | a calendar date, no time and no timezone     | `2024-02-29`               |
| `Time`     | a wall-clock time, no date and no timezone   | `13:45:00.000`             |
| `DateTime` | an instant, in UTC                           | `2024-02-29T13:45:00.000Z` |
| `Duration` | an exact length of time, in days and smaller | `P1DT12H`                  |

All of them are small immutable classes, and each has a [zod](https://zod.dev)
schema in `z`.

## Installation

```sh
npm install @reasonable-stack/types
```

Requires TypeScript 6.0 or later for the types. [zod](https://zod.dev) 4 is
installed along with it.

## Quick start

```ts
import { Date, DateTime, Decimal, Duration, Time } from '@reasonable-stack/types';

const due = Date.from('2024-02-28').add(Duration.days(2));
due.toString(); // => '2024-03-01'

const meeting = DateTime.from('2024-02-29T13:45-03:00');
meeting.add(Duration.minutes(90)).toString(); // => '2024-02-29T18:15:00.000Z'

const lunch = Time.from('12:00');
lunch.diff(Time.from('13:30')).toString(); // => 'PT1H30M'

const price = Decimal.from('19.90');
price.mult(Decimal.from(3)).toString(); // => '59.70'

JSON.stringify({ due, meeting }); // => '{"due":"2024-03-01","meeting":"2024-02-29T16:45:00.000Z"}'
```

> **Tip:** importing `Date` by name shadows the native `Date` in that module.
> If you need both, rename it on import
> (`import { Date as CalendarDate } from '@reasonable-stack/types'`) or use a
> namespace import (`import * as t from '@reasonable-stack/types'`).

## Common behavior

Every type follows the same rules:

- **Construction.** `new` takes the fields; the static `from` takes anything
  else the type can be read from (an ISO string, a number, a native `Date`, …)
  and returns an instance as is.
- **Immutable.** Fields are read-only and every operation returns a new
  instance.
- **Strict.** Malformed strings throw a `SyntaxError`, and out-of-range fields
  throw a `RangeError` instead of rolling over — `2023-02-29`, `24:00` and
  `13:60` are all errors.
- **Serializes as a string.** `toString()` and `toJSON()` return the same
  string (ISO 8601 for the date and time types), so instances work in template
  literals and `JSON.stringify`.
- **Comparison.** `a.compare(b)` returns `-1`, `0` or `1`.
- **Collections.** Each type has static `sort`, `min` and `max`, which only
  take values of their own type. `sort` sorts the array in place and returns
  it; `min` and `max` throw a `RangeError` on an empty array.

```ts
const dates = [Date.from('2024-03-01'), Date.from('2023-12-31')];

Date.sort([...dates]).map(String); // => ['2023-12-31', '2024-03-01']
Date.min(dates).toString();        // => '2023-12-31'
```

The instance `compare` is handy for sorting records by one of their fields:

```ts
const events = [
  { name: 'launch', at: Date.from('2024-03-01') },
  { name: 'kickoff', at: Date.from('2023-12-31') },
];

events.toSorted((a, b) => a.at.compare(b.at)).map((e) => e.name);
// => ['kickoff', 'launch']

events.toSorted((a, b) => b.at.compare(a.at)).map((e) => e.name);
// => ['launch', 'kickoff'] (descending)
```

## `Decimal`

An exact decimal number, of any precision, inspired by Elixir's
[`decimal`][elixir-decimal]. Use it wherever `0.1 + 0.2` must be `0.3`:
money, quantities, `NUMERIC` database columns.

[elixir-decimal]: https://hexdocs.pm/decimal/

```ts
import { Decimal } from '@reasonable-stack/types';

0.1 + 0.2;                                           // => 0.30000000000000004
Decimal.from(0.1).add(Decimal.from(0.2)).toString(); // => '0.3'

const price = Decimal.from('19.90');
price.mult(Decimal.from(3)).toString();              // => '59.70'
price.div(Decimal.from(3)).round(2).toString();      // => '6.63'
```

A decimal is a sign, an integer coefficient and an exponent —
`sign * coef * 10 ** exp` — so `Decimal.from('-1.50')` is
`{ sign: -1, coef: 150n, exp: -2 }`. Only finite values exist: there is no
`NaN`, no infinity and no negative zero.

```ts
Decimal.from('-1.50');                          // from a string, strict
Decimal.from('1.2e3');                          // exponents are fine
Decimal.from(0.1);                              // from a number's shortest form, so exactly 0.1
Decimal.from(12345678901234567890n);            // from a bigint
new Decimal({ sign: -1, coef: 150n, exp: -2 }); // from its fields
```

Malformed strings throw a `SyntaxError`. `NaN`, infinities and exponents
beyond `-6176..6144` throw a `RangeError`.

### Arithmetic

`add`, `sub`, `mult` and `rem` are exact. Trailing zeros are kept,
since they carry meaning (`1.50` is a price, `1.5` may not be):

```ts
Decimal.from('1.10').add(Decimal.from(2)).toString();     // => '3.10'
Decimal.from('1.5').mult(Decimal.from('2.0')).toString(); // => '3.00'
```

`div` and `sqrt` are exact when the result fits in 34 significant digits, and
otherwise round half up to 34 digits, the default precision of Elixir's
`decimal`. Round the result to the places you need:

```ts
const one = Decimal.from(1);

one.div(Decimal.from(4)).toString();          // => '0.25'
one.div(Decimal.from(3)).toString();          // => '0.3333333333333333333333333333333333'
one.div(Decimal.from(3)).round(2).toString(); // => '0.33'
```

Dividing by zero, and the square root of a negative, throw a `RangeError`.

Operands must be decimals: convert other values with `Decimal.from` first.

| method                         | returns        | description                                                    |
| :----------------------------- | :------------- | :------------------------------------------------------------- |
| `add(other)`                   | `Decimal`      | the sum                                                        |
| `sub(other)`                   | `Decimal`      | the difference, `this − other`                                 |
| `mult(other)`                  | `Decimal`      | the product                                                    |
| `div(other)`                   | `Decimal`      | the quotient, up to 34 significant digits                      |
| `rem(other)`                   | `Decimal`      | the remainder of the integer division, with the sign of `this` |
| `negate()`                     | `Decimal`      | the opposite                                                   |
| `abs()`                        | `Decimal`      | the absolute value                                             |
| `sqrt()`                       | `Decimal`      | the square root, up to 34 significant digits                   |
| `round(places, mode)`          | `Decimal`      | rounds to exactly `places` decimal places                      |
| `normalize()`                  | `Decimal`      | drops trailing zeros, `1.50` → `1.5`                           |
| `scale()`                      | `number`       | the number of decimal places, trailing zeros included          |
| `compare(other)`               | `-1 \| 0 \| 1` | compares values, `1.0` and `1.00` are equal                    |
| `eq`, `gt`, `lt`, `gte`, `lte` | `boolean`      | compares values                                                |
| `isInteger()`                  | `boolean`      | whether there are no significant decimal places                |
| `isPositive()`                 | `boolean`      | whether greater than zero                                      |
| `isNegative()`                 | `boolean`      | whether less than zero                                         |
| `toBigInt()`                   | `bigint`       | the value as a bigint, throws if it has significant decimals   |
| `toNumber()`                   | `number`       | the nearest number, which may lose precision                   |
| `toString(format)`             | `string`       | see below                                                      |

### Rounding

`round(places = 0, mode = 'half_up')` rounds to exactly `places` decimal
places, adding trailing zeros if needed. Negative `places` round to tens,
hundreds, and so on.

```ts
Decimal.from('1.235').round(2).toString(); // => '1.24'
Decimal.from('1.5').round(3).toString();   // => '1.500'
Decimal.from('155').round(-1).toString();  // => '160'
```

The modes are Elixir's, and their union is exported as the `Rounding` type:

| mode          | `2.5` | `-2.5` | `1.6` | `-1.1` |
| :------------ | ----: | -----: | ----: | -----: |
| `'up'`        |   `3` |   `-3` |   `2` |   `-2` |
| `'down'`      |   `2` |   `-2` |   `1` |   `-1` |
| `'ceiling'`   |   `3` |   `-2` |   `2` |   `-1` |
| `'floor'`     |   `2` |   `-3` |   `1` |   `-2` |
| `'half_up'`   |   `3` |   `-3` |   `2` |   `-1` |
| `'half_down'` |   `2` |   `-2` |   `2` |   `-1` |
| `'half_even'` |   `2` |   `-2` |   `2` |   `-1` |

### Formatting

`toString(format = 'normal')` takes one of four formats. `toJSON()` and
template literals use `'normal'`, so a decimal serializes as a string and
keeps its precision.

| format         | `1.23e3`    | `0.0000001`   | `1.00`     |
| :------------- | :---------- | :------------ | :--------- |
| `'normal'`     | `'1230'`    | `'0.0000001'` | `'1.00'`   |
| `'scientific'` | `'1.23E+3'` | `'1E-7'`      | `'1.00'`   |
| `'raw'`        | `'123E1'`   | `'1E-7'`      | `'100E-2'` |
| `'xsd'`        | `'1230.0'`  | `'0.0000001'` | `'1.0'`    |

```ts
JSON.stringify({ price: Decimal.from('1.50') }); // => '{"price":"1.50"}'
```

## Dates and times

JavaScript's native `Date` is a single type doing the job of several: it is an
instant, a calendar date and a wall-clock time all at once, it silently
accepts invalid input, it counts months from zero and it is mutable. `Date`,
`Time`, `DateTime` and `Duration` give each concept its own small, immutable
type.

They are meant to be simpler than [Temporal][temporal]: no calendars other
than ISO 8601, no IANA timezones, no daylight saving time, no months or years
in durations.

[temporal]: https://tc39.es/proposal-temporal/docs/

On top of the common behavior:

- **Months start at 1.** January is `1`, December is `12`.
- **Years range from 0 to 9999**, so ISO strings always have a 4-digit year.
  Years 0 to 99 are taken literally (`0050` is year 50, not 1950).
- **`diff` goes from `this` to `other`.** `a.diff(b)` is `b − a`, so
  `a.add(a.diff(b))` is always `b`.
- **Numbers and native dates are read in UTC.** A number is milliseconds since
  the Unix epoch, and `Date.from`, `Time.from` and `DateTime.from` take the
  UTC date or time of a native `Date`.

### `Date`

A calendar date: a year, a month and a day. No time, no timezone.

```ts
Date.from('2024-02-29');                     // from an ISO date (YYYY-MM-DD)
Date.from(1709225130500);                    // the UTC date of milliseconds since the Unix epoch
Date.from(new globalThis.Date());            // the UTC date of a native Date
new Date({ year: 2024, month: 2, day: 29 }); // from its fields
Date.today();                                // the current date in UTC
```

| field   | range     |
| :------ | :-------- |
| `year`  | `0..9999` |
| `month` | `1..12`   |
| `day`   | `1..31`   |

| method                           | returns        | description                                  |
| :------------------------------- | :------------- | :------------------------------------------- |
| `add(duration)`                  | `Date`         | moves forward by the duration's whole days   |
| `sub(duration)`                  | `Date`         | moves backward by the duration's whole days  |
| `diff(other)`                    | `Duration`     | the number of days from this date to `other` |
| `compare(other)`                 | `-1 \| 0 \| 1` | compares dates                               |
| `beginningOf('year' \| 'month')` | `Date`         | the first day of the year or month           |
| `endOf('year' \| 'month')`       | `Date`         | the last day of the year or month            |
| `toString()`                     | `string`       | e.g. `'2024-02-29'`                          |

Dates only move in whole days. Whatever is left of a duration in hours,
minutes, seconds or milliseconds is ignored:

```ts
const date = Date.from('2024-01-01');

date.add(Duration.hours(48)).toString(); // => '2024-01-03'
date.add(Duration.hours(5)).toString();  // => '2024-01-01'

Date.from('2024-02-14').endOf('month').toString(); // => '2024-02-29'
```

### `Time`

A wall-clock time, with millisecond precision. No date, no timezone.

```ts
Time.from('13:45');                 // HH:MM
Time.from('13:45:30');              // HH:MM:SS
Time.from('13:45:30.5');            // HH:MM:SS.s, up to 3 fraction digits
Time.from(49_530_000);              // milliseconds, wrapped around midnight
Time.from(new globalThis.Date());   // the UTC time of a native Date
new Time({ hour: 13, minute: 45 }); // second and millisecond default to 0
Time.now();                         // the current time in UTC
```

| field         | range    |
| :------------ | :------- |
| `hour`        | `0..23`  |
| `minute`      | `0..59`  |
| `second`      | `0..59`  |
| `millisecond` | `0..999` |

| method                                        | returns        | description                                  |
| :-------------------------------------------- | :------------- | :------------------------------------------- |
| `add(duration)`                               | `Time`         | moves forward, wrapping around midnight      |
| `sub(duration)`                               | `Time`         | moves backward, wrapping around midnight     |
| `diff(other)`                                 | `Duration`     | the time from this time to `other`           |
| `compare(other)`                              | `-1 \| 0 \| 1` | compares times                               |
| `beginningOf('hour' \| 'minute' \| 'second')` | `Time`         | the first millisecond of the unit            |
| `endOf('hour' \| 'minute' \| 'second')`       | `Time`         | the last millisecond of the unit             |
| `toString()`                                  | `string`       | always `HH:MM:SS.sss`, e.g. `'13:45:00.000'` |

Times wrap around midnight, so adding whole days leaves a time unchanged:

```ts
Time.from('23:00').add(Duration.hours(2)).toString(); // => '01:00:00.000'
Time.from('10:00').add(Duration.days(3)).toString();  // => '10:00:00.000'
```

### `DateTime`

An instant in time, in UTC. The date and time fields are the wall-clock
reading in UTC.

```ts
DateTime.from('2024-02-29T13:45:30.5-03:00'); // from an ISO date-time, converted to UTC
DateTime.from(1709225130500);                 // from milliseconds since the Unix epoch
DateTime.from(new globalThis.Date());         // from a native Date
new DateTime({                                // from its fields, in UTC
  year: 2024, month: 2, day: 29,
  hour: 13, minute: 45,                       // second and millisecond default to 0
});
DateTime.now();                               // the current instant
```

ISO strings must include an offset, either `Z` or `±HH:MM`. A date-time without
one is ambiguous, so `DateTime.from('2024-02-29T13:45')` throws a
`SyntaxError`. The offset is only used to find the instant, and is not kept:

```ts
DateTime.from('2024-02-29T13:45-03:00').toString(); // => '2024-02-29T16:45:00.000Z'
```

| field         | range     |
| :------------ | :-------- |
| `year`        | `0..9999` |
| `month`       | `1..12`   |
| `day`         | `1..31`   |
| `hour`        | `0..23`   |
| `minute`      | `0..59`   |
| `second`      | `0..59`   |
| `millisecond` | `0..999`  |

`epoch` is the instant in milliseconds since the Unix epoch, the same number
`DateTime.from` takes:

```ts
DateTime.from('2024-02-29T13:45:30.5Z').epoch; // => 1709214330500
```

`Unit` below is one of `'year'`, `'month'`, `'day'`, `'hour'`, `'minute'` or
`'second'`.

| method              | returns        | description                                      |
| :------------------ | :------------- | :----------------------------------------------- |
| `add(duration)`     | `DateTime`     | moves forward                                    |
| `sub(duration)`     | `DateTime`     | moves backward                                   |
| `diff(other)`       | `Duration`     | the exact time from this instant to `other`      |
| `compare(other)`    | `-1 \| 0 \| 1` | compares instants                                |
| `beginningOf(unit)` | `DateTime`     | the first millisecond of the unit                |
| `endOf(unit)`       | `DateTime`     | the last millisecond of the unit                 |
| `toDate()`          | `Date`         | the date in UTC                                  |
| `toTime()`          | `Time`         | the time in UTC                                  |
| `toString()`        | `string`       | always in UTC, e.g. `'2024-02-29T13:45:00.000Z'` |

Two ISO strings for the same instant are equal date-times, whatever their
offsets:

```ts
const a = DateTime.from('2024-01-01T12:00+02:00');
const b = DateTime.from('2024-01-01T10:00Z');

a.compare(b);         // => 0
a.diff(b).toString(); // => 'PT0S'
```

Because date-times are always in UTC, a day is always exactly 24 hours — there
is no daylight saving time to account for. The date and time are read in UTC,
which may not be the date and time of the parsed string:

```ts
const night = DateTime.from('2024-02-29T23:30-03:00');

night.toDate().toString(); // => '2024-03-01'
night.toTime().toString(); // => '02:30:00.000'
```

### `Duration`

An exact length of time, positive or negative. Durations have no months or
years, since those have no fixed length, so any two durations can be compared.

```ts
new Duration({ days: 1, hours: 1.5 }); // any combination of fields, all optional, fractions are fine
Duration.from('P1DT12H');              // from an ISO 8601 duration
Duration.from(250);                    // from milliseconds
Duration.days(1);                      // whole units: the argument is truncated
Duration.hours(2);
Duration.minutes(5);
Duration.seconds(30);
Duration.milliseconds(250);
```

`Duration.days`, `hours`, `minutes`, `seconds` and `milliseconds` truncate
their argument, so `Duration.hours(1.5)` is one hour. Use the constructor for
fractions: `new Duration({ hours: 1.5 })` is one hour and thirty minutes.

ISO strings take days, hours, minutes and seconds (with an optional fraction),
and an optional leading sign. Years, months and weeks throw a `SyntaxError`.

Fields are normalized, so every duration has a single representation:

```ts
const duration = new Duration({ hours: 36 });

duration.days;  // => 1
duration.hours; // => 12
```

| field          | range     |
| :------------- | :-------- |
| `days`         | any       |
| `hours`        | `±0..23`  |
| `minutes`      | `±0..59`  |
| `seconds`      | `±0..59`  |
| `milliseconds` | `±0..999` |

A negative duration has every field negative: `-36` hours is `{ days: -1,
hours: -12 }`. The total is rounded to whole milliseconds, and non-finite
values (`NaN`, `Infinity`) throw a `RangeError`.

| method           | returns        | description                            |
| :--------------- | :------------- | :------------------------------------- |
| `add(duration)`  | `Duration`     | the sum                                |
| `sub(duration)`  | `Duration`     | the difference, `this − duration`      |
| `diff(other)`    | `Duration`     | the difference, `other − this`         |
| `compare(other)` | `-1 \| 0 \| 1` | compares total lengths                 |
| `toString()`     | `string`       | an ISO 8601 duration, e.g. `'P1DT12H'` |

```ts
Duration.hours(36).compare(Duration.days(2)); // => -1

new Duration({}).toString();             // => 'PT0S'
Duration.milliseconds(-1250).toString(); // => '-PT1.25S'
```

## Shorthands

`today()`, `now()` and the `Duration` units are exported as plain functions:

| function          | same as                    |
| :---------------- | :------------------------- |
| `today()`         | `Date.today()`             |
| `now()`           | `DateTime.now()`           |
| `days(n)`         | `Duration.days(n)`         |
| `hours(n)`        | `Duration.hours(n)`        |
| `minutes(n)`      | `Duration.minutes(n)`      |
| `seconds(n)`      | `Duration.seconds(n)`      |
| `milliseconds(n)` | `Duration.milliseconds(n)` |

```ts
import { days, now, today } from '@reasonable-stack/types';

today().toString();              // e.g. '2024-02-29'
now().toString();                // e.g. '2024-02-29T13:45:00.000Z'
today().add(days(7)).toString(); // e.g. '2024-03-07'
```

## Zod schemas

`z` is [zod](https://zod.dev) 4, plus a schema for each type in this package:

| schema         | takes                | `z.coerce` also takes                    |
| :------------- | :------------------- | :--------------------------------------- |
| `z.date()`     | `Date` instances     | ISO dates, `'2024-02-29'`                |
| `z.time()`     | `Time` instances     | ISO times, `'13:45:30'`                  |
| `z.datetime()` | `DateTime` instances | ISO date-times, `'2024-02-29T13:45:30Z'` |
| `z.duration()` | `Duration` instances | ISO durations, `'PT1H'`                  |
| `z.decimal()`  | `Decimal` instances  | strings, numbers and bigints             |

```ts
import { z } from '@reasonable-stack/types';

const Invoice = z.object({
  due:   z.coerce.date(),
  total: z.coerce.decimal(),
  notes: z.string().optional(),
});

const invoice = Invoice.parse({ due: '2024-03-01', total: '59.70' });

invoice.due.toString();                               // => '2024-03-01'
invoice.total.toString();                             // => '59.70'
Invoice.safeParse({ due: 'nope', total: 1 }).success; // => false
```

The `z.coerce` schemas pass instances through as they are and read the rest with
the type's `from`, so a malformed or out-of-range value is a validation issue,
not an exception.

`z.coerce.boolean()` replaces zod's, which turns any truthy value into `true`,
`'false'` included. It takes booleans, `0` and `1`, and the strings `'true'`,
`'false'`, `'1'` and `'0'` in any case; anything else is a validation issue:

```ts
z.coerce.boolean().parse('FALSE');           // => false
z.coerce.boolean().parse(1);                 // => true
z.coerce.boolean().safeParse('yes').success; // => false
```

Everything else is zod's, untouched: `z.object`, `z.string`, `z.infer`,
`z.ZodError` and so on.

> **Tip:** `z.date()` is this package's `Date`, not the native one. zod's own
> date schemas are still there under `z.iso`, such as `z.iso.date()` for ISO
> date strings.

## License

[MIT](./LICENSE)
