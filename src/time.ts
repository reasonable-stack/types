import { Duration } from './duration';
import * as c from './compare';
import * as u from './utils';

type Components = {
  hour: number,
  minute: number,
  second?: number,
  millisecond?: number,
};

type TimeISOString = string;
type milliseconds = number;

export class Time {
  public  readonly hour:        number; // 0..23
  public  readonly minute:      number; // 0..59
  public  readonly second:      number; // 0..59
  public  readonly millisecond: number; // 0..999
  private readonly '~ms':       number; // milliseconds since midnight

  constructor(components: Components) {
    const { hour, minute, second, millisecond } = validate(components);

    this.hour        = hour;
    this.minute      = minute;
    this.second      = second;
    this.millisecond = millisecond;
    this['~ms']      = toMs(this);
  }

  static from(value: Time | TimeISOString | milliseconds | globalThis.Date): Time {
    return value instanceof Time         ? value
      : typeof value === 'string'        ? new Time(parse(value))
      : value instanceof globalThis.Date ? new Time(fromMs(value.getTime()))
      : !Number.isInteger(value)         ? u.raise(new RangeError(`Invalid epoch: ${value} (expected an integer)`))
      :                                    new Time(fromMs(value));
  }

  static now(): Time {
    const now = new globalThis.Date();

    return new Time({
      hour:        now.getUTCHours(),
      minute:      now.getUTCMinutes(),
      second:      now.getUTCSeconds(),
      millisecond: now.getUTCMilliseconds(),
    });
  }

  static sort(values: Time[]): Time[] { return c.sort(values); }
  static min (values: Time[]): Time   { return c.min(values);  }
  static max (values: Time[]): Time   { return c.max(values);  }

  add (duration: Duration): Time     { return new Time(fromMs(this['~ms'] + subDayMs(duration))); }
  sub (duration: Duration): Time     { return new Time(fromMs(this['~ms'] - subDayMs(duration))); }
  diff(other: Time):        Duration { return Duration.milliseconds(other['~ms'] - this['~ms']);  }

  compare(other: Time): c.Order {
    return this['~ms'] < other['~ms'] ? -1
         : this['~ms'] > other['~ms'] ? 1
         : 0;
  }

  beginningOf(unit: 'hour' | 'minute' | 'second'): Time {
    return unit === 'hour'   ? new Time({ hour: this.hour, minute: 0                                })
         : unit === 'minute' ? new Time({ hour: this.hour, minute: this.minute                      })
         :                     new Time({ hour: this.hour, minute: this.minute, second: this.second });
  }

  endOf(unit: 'hour' | 'minute' | 'second'): Time {
    return unit === 'hour'   ? new Time({ hour: this.hour, minute: 59,          second: 59,          millisecond: 999 })
         : unit === 'minute' ? new Time({ hour: this.hour, minute: this.minute, second: 59,          millisecond: 999 })
         :                     new Time({ hour: this.hour, minute: this.minute, second: this.second, millisecond: 999 });
  }

  toString(): string { return unparse(this); }
    toJSON(): string { return unparse(this); }

  [Symbol.for('nodejs.util.inspect.custom')](): string { return `Time<${this.toString()}>`; }
}

export const now = Time.now.bind(Time);

// // // // // // // // // // // // // // // // // // // // // // // // // // //
// PRIVATE                                                                    //
// // // // // // // // // // // // // // // // // // // // // // // // // // //

// ISO 8601 extended local time: `HH:MM`, `HH:MM:SS` or `HH:MM:SS.fff` (up to
// millisecond precision). Time zone designators are not accepted.
const ISO_TIME = /^(\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3}))?)?$/;

const validate = (c: Components): Required<Components> => {
  const { hour, minute, second = 0, millisecond = 0 } = c;

  return !Number.isInteger(hour)        || hour        < 0 || hour        > 23  ? u.raise(new RangeError(`Invalid hour: ${hour} (expected 0..23)`))
       : !Number.isInteger(minute)      || minute      < 0 || minute      > 59  ? u.raise(new RangeError(`Invalid minute: ${minute} (expected 0..59)`))
       : !Number.isInteger(second)      || second      < 0 || second      > 59  ? u.raise(new RangeError(`Invalid second: ${second} (expected 0..59)`))
       : !Number.isInteger(millisecond) || millisecond < 0 || millisecond > 999 ? u.raise(new RangeError(`Invalid millisecond: ${millisecond} (expected 0..999)`))
       : { hour, minute, second, millisecond };
};

const parse = (value: string): Components => {
  const match = ISO_TIME.exec(value);

  if (!match) throw new SyntaxError(`Invalid ISO 8601 time: ${JSON.stringify(value)}`);

  const [, hour, minute, second, fraction] = match;

  return {
    hour:        Number(hour),
    minute:      Number(minute),
    second:      Number(second ?? 0),
    millisecond: Number((fraction ?? '').padEnd(3, '0')),
  };
};

const pad     = (n: number, width: number): string => String(n).padStart(width, '0');
const unparse = (value: Time): string =>
  `${pad(value.hour, 2)}:${pad(value.minute, 2)}:${pad(value.second, 2)}.${pad(value.millisecond, 3)}`;

const subDayMs = (d: Duration): number => d.hours * 3_600_000 + d.minutes * 60_000 + d.seconds * 1_000 + d.milliseconds;

const toMs = ({ hour, minute, second, millisecond }: Required<Components>): number =>
  hour * 3_600_000 + minute * 60_000 + second * 1_000 + millisecond;

const MS_PER_DAY = 86_400_000;

const fromMs = (ms: number): Required<Components> => {
  const t = ((ms % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;

  return {
    hour:        Math.floor(t / 3_600_000),
    minute:      Math.floor(t /    60_000) % 60,
    second:      Math.floor(t /     1_000) % 60,
    millisecond: t                         % 1_000,
  };
};
