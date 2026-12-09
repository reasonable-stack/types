import { u } from './utils.js';

type Components = {
  days?:         number;
  hours?:        number;
  minutes?:      number;
  seconds?:      number;
  milliseconds?: number;
};

type DurationISOString = string;
type milliseconds = number;

export class Duration {
  public  readonly days:         number;
  public  readonly hours:        number;
  public  readonly minutes:      number;
  public  readonly seconds:      number;
  public  readonly milliseconds: number;
  private readonly '~total':     number;

  constructor(components: Components) {
    const total = Math.round(
        ((components.days         ?? 0) * 86_400_000)
      + ((components.hours        ?? 0) * 3_600_000)
      + ((components.minutes      ?? 0) * 60_000)
      + ((components.seconds      ?? 0) * 1_000)
      + ((components.milliseconds ?? 0)),
    );

    if (!Number.isFinite(total)) throw new RangeError('Invalid duration: components must be finite numbers');

    this.days         = u.trunc(total / 86_400_000)         + 0;
    this.hours        = u.trunc(total /  3_600_000) % 24    + 0;
    this.minutes      = u.trunc(total /     60_000) % 60    + 0;
    this.seconds      = u.trunc(total /      1_000) % 60    + 0;
    this.milliseconds = u.trunc(total /          1) % 1_000 + 0;
    this['~total']    = total;
  }

  static from(value: Duration | DurationISOString | milliseconds) {
    return value instanceof Duration ? value
         : typeof value === 'string' ? new Duration(parse(value))
         : !Number.isFinite(value)   ? u.raise(new RangeError(`Cannot convert ${value} to a duration`))
         :                             Duration.milliseconds(value);
  }

  static days        (n: number) { return new Duration({ days:         u.trunc(n) }); }
  static hours       (n: number) { return new Duration({ hours:        u.trunc(n) }); }
  static minutes     (n: number) { return new Duration({ minutes:      u.trunc(n) }); }
  static seconds     (n: number) { return new Duration({ seconds:      u.trunc(n) }); }
  static milliseconds(n: number) { return new Duration({ milliseconds: u.trunc(n) }); }

  static sort(values: Duration[]) { return u.sort(values); }
  static min (values: Duration[]) { return u.min(values);  }
  static max (values: Duration[]) { return u.max(values);  }

  add (other: Duration) { return new Duration({ milliseconds: this['~total'] + other['~total'] }); }
  sub (other: Duration) { return new Duration({ milliseconds: this['~total'] - other['~total'] }); }
  diff(other: Duration) { return other.sub(this); }

  compare(other: Duration) {
    return this['~total'] < other['~total'] ? -1
         : this['~total'] > other['~total'] ? 1
         : 0;
  }

  toString(): string { return unparse(this); }
    toJSON(): string { return unparse(this); }

  [Symbol.for('nodejs.util.inspect.custom')](): string { return `Duration<${this.toString()}>`; }
}

export const days = Duration.days.bind(Duration);
export const hours = Duration.hours.bind(Duration);
export const minutes = Duration.minutes.bind(Duration);
export const seconds = Duration.seconds.bind(Duration);
export const milliseconds = Duration.milliseconds.bind(Duration);

// ISO 8601 duration restricted to fixed-length units (no years, months or
// weeks), with an optional leading sign and a fractional seconds component.
const ISO_DURATION = /^([+-])?P(?:(\d{1,})D)?(?:T(?:(\d{1,})H)?(?:(\d{1,})M)?(?:(\d{1,})(?:[.,](\d{1,}))?S)?)?$/;

const parse = (value: string): Components => {
  const match = ISO_DURATION.exec(value);

  if (!match || value.endsWith('P') || value.endsWith('T')) {
    throw new SyntaxError(`Invalid ISO 8601 duration: ${JSON.stringify(value)}`);
  }

  const [, sign, days, hours, minutes, seconds, fraction] = match;
  const k = sign === '-' ? -1 : 1;

  return {
    days:         k * Number(days    ?? 0),
    hours:        k * Number(hours   ?? 0),
    minutes:      k * Number(minutes ?? 0),
    seconds:      k * Number(seconds ?? 0),
    milliseconds: k * Number(`0.${fraction ?? 0}`) * 1_000,
  };
};

const ZERO = new Duration({});

const unparse = (value: Duration): string => {
  const sign = value.compare(ZERO) === -1 ? '-' : '';
  const d    = Math.abs(value.days);
  const h    = Math.abs(value.hours);
  const m    = Math.abs(value.minutes);
  const s    = Math.abs(value.seconds);
  const ms   = Math.abs(value.milliseconds);

  const fraction = ms === 0 ? '' : `.${String(ms).padStart(3, '0').replace(/0{1,}$/, '')}`;
  const date     = d === 0 ? '' : `${d}D`;
  const time     = (h === 0 ? '' : `${h}H`)
                 + (m === 0 ? '' : `${m}M`)
                 + (s === 0 && ms === 0 ? '' : `${s}${fraction}S`);

  if (date === '' && time === '') return 'PT0S';

  return `${sign}P${date}${time === '' ? '' : `T${time}`}`;
};
