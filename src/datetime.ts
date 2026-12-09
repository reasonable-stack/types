import { Date } from './date';
import { Duration } from './duration';
import { Time } from './time';
import * as c from './compare';
import * as u from './utils';

type Components = {
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second?: number,
  millisecond?: number,
};

type Epoch = number;
type DateTimeISOString = string;
type Unit = 'year' | 'month' | 'day' | 'hour' | 'minute' | 'second';

// A UTC instant with millisecond precision between 0000-01-01T00:00:00Z and
// 9999-12-31T23:59:59.999Z. Offsets are applied when parsing; components are
// always in UTC.
export class DateTime {
  public  readonly year:        number; // 0..9999
  public  readonly month:       number; // 1..12
  public  readonly day:         number; // 1..31
  public  readonly hour:        number; // 0..23
  public  readonly minute:      number; // 0..59
  public  readonly second:      number; // 0..59
  public  readonly millisecond: number; // 0..999
  private readonly '~ms':       number; // milliseconds since 1970-01-01T00:00:00Z

  constructor(components: Components) {
    const date = new Date(components);
    const time = new Time(components);

    this.year        = date.year;
    this.month       = date.month;
    this.day         = date.day;
    this.hour        = time.hour;
    this.minute      = time.minute;
    this.second      = time.second;
    this.millisecond = time.millisecond;
    this['~ms']      = toEpochMs(date, time);
  }

  static from(value: DateTime | Epoch | DateTimeISOString | globalThis.Date): DateTime {
    return value instanceof DateTime        ? value
         : typeof value === 'string'        ? parse(value)
         : value instanceof globalThis.Date ? fromEpochMs(value.getTime())
         : !Number.isInteger(value)         ? u.raise(new RangeError(`Invalid epoch: ${value} (expected an integer)`))
         :                                    fromEpochMs(value);
  }

  static now(): DateTime {
    return fromEpochMs(globalThis.Date.now());
  }

  static sort(values: DateTime[]): DateTime[] { return c.sort(values); }
  static min (values: DateTime[]): DateTime   { return c.min(values);  }
  static max (values: DateTime[]): DateTime   { return c.max(values);  }

  add (duration: Duration): DateTime { return fromEpochMs(this['~ms'] + durationMs(duration));   }
  sub (duration: Duration): DateTime { return fromEpochMs(this['~ms'] - durationMs(duration));   }
  diff(other: DateTime):    Duration { return Duration.milliseconds(other['~ms'] - this['~ms']); }

  compare(other: DateTime): c.Order {
    return this['~ms'] < other['~ms'] ? -1
         : this['~ms'] > other['~ms'] ? 1
         : 0;
  }

  beginningOf(unit: Unit): DateTime {
    return unit === 'year' || unit === 'month' ? combine(this.toDate().beginningOf(unit), MIDNIGHT)
         : unit === 'day'                      ? combine(this.toDate(),                   MIDNIGHT)
         :                                       combine(this.toDate(),                   this.toTime().beginningOf(unit));
  }

  endOf(unit: Unit): DateTime {
    return unit === 'year' || unit === 'month' ? combine(this.toDate().endOf(unit), END_OF_DAY)
         : unit === 'day'                      ? combine(this.toDate(),             END_OF_DAY)
         :                                       combine(this.toDate(),             this.toTime().endOf(unit));
  }

  toDate(): Date { return new Date({ year: this.year, month: this.month, day: this.day }); }
  toTime(): Time { return new Time({ hour: this.hour, minute: this.minute, second: this.second, millisecond: this.millisecond }); }

  toString(): string { return unparse(this); }
    toJSON(): string { return unparse(this); }

  [Symbol.for('nodejs.util.inspect.custom')](): string { return `DateTime<${this.toString()}>`; }
}

export const now = DateTime.now.bind(DateTime);

// // // // // // // // // // // // // // // // // // // // // // // // // // //
// PRIVATE                                                                    //
// // // // // // // // // // // // // // // // // // // // // // // // // // //

const MS_PER_DAY = 86_400_000;
const EPOCH      = new Date({ year: 1970, month: 1, day: 1 });
const MIDNIGHT   = new Time({ hour: 0,  minute: 0 });
const END_OF_DAY = new Time({ hour: 23, minute: 59, second: 59, millisecond: 999 });

const durationMs = (d: Duration): number =>
  d.days * MS_PER_DAY + d.hours * 3_600_000 + d.minutes * 60_000 + d.seconds * 1_000 + d.milliseconds;

const toEpochMs = (date: Date, time: Time): number =>
  EPOCH.diff(date).days * MS_PER_DAY + durationMs(MIDNIGHT.diff(time));

const MIN_MS = toEpochMs(new Date({ year: 0,    month: 1,  day: 1  }), MIDNIGHT);
const MAX_MS = toEpochMs(new Date({ year: 9999, month: 12, day: 31 }), END_OF_DAY);

const combine = (date: Date, time: Time): DateTime => new DateTime({
  year:        date.year,
  month:       date.month,
  day:         date.day,
  hour:        time.hour,
  minute:      time.minute,
  second:      time.second,
  millisecond: time.millisecond,
});

const fromEpochMs = (ms: number): DateTime => {
  if (!Number.isInteger(ms) || ms < MIN_MS || ms > MAX_MS) {
    throw new RangeError(`DateTime out of range (expected 0000-01-01T00:00:00Z..9999-12-31T23:59:59.999Z)`);
  }

  const days = Math.floor(ms / MS_PER_DAY);

  return combine(
    EPOCH.add(Duration.days(days)),
    MIDNIGHT.add(Duration.milliseconds(ms - days * MS_PER_DAY)),
  );
};

// ISO 8601 extended date-time with a mandatory zone designator:
// `YYYY-MM-DDTHH:MM[:SS[.fff]]` followed by `Z` or `±HH:MM`.
const ISO_DATETIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2}(?:[.,]\d{1,3})?)?)(?:Z|([+-])(\d{2}):(\d{2}))$/;

const parse = (value: string): DateTime => {
  const match = ISO_DATETIME.exec(value);

  if (!match) throw new SyntaxError(`Invalid ISO 8601 date-time: ${JSON.stringify(value)}`);

  const [, date, time, sign, offsetHours = '0', offsetMinutes = '0'] = match;
  const hh = Number(offsetHours);
  const mm = Number(offsetMinutes);

  if (hh > 23 || mm > 59) throw new RangeError(`Invalid offset: ${sign}${offsetHours}:${offsetMinutes}`);

  const offsetMs = (sign === '-' ? -1 : 1) * (hh * 3_600_000 + mm * 60_000);

  return fromEpochMs(toEpochMs(Date.from(date!), Time.from(time!)) - offsetMs);
};

const unparse = (value: DateTime): string => `${value.toDate().toString()}T${value.toTime().toString()}Z`;
