import { Duration } from './duration';
import * as c from './compare';
import * as u from './utils';

type Epoch = number;
type DateISOString = string;
type Components = { year: number; month: number; day: number };

export class Date {
  public  readonly year:        number; // 0..9999
  public  readonly month:       number; // 1..12
  public  readonly day:         number; // 1..31
  private readonly '~epochDay': number; // days since 1970-01-01

  constructor(components: Components) {
    const { year, month, day } = validate(components);

    this.year        = year;
    this.month       = month;
    this.day         = day;
    this['~epochDay'] = toEpochDay(this);
  }

  static from(value: Date | Epoch | DateISOString | globalThis.Date): Date {
    return value instanceof Date         ? value
      : typeof value === 'string'        ? new Date(parse(value))
      : value instanceof globalThis.Date ? new Date(fromEpochDay(Math.floor(value.getTime() / 86_400_000)))
      : !Number.isInteger(value)         ? u.raise(new RangeError(`Invalid epoch: ${value} (expected an integer)`))
      :                                    new Date(fromEpochDay(Math.floor(value / 86_400_000)));
  }

  static today(): Date {
    const now = new globalThis.Date();

    return new Date({
      year:  now.getUTCFullYear(),
      month: now.getUTCMonth() + 1,
      day:   now.getUTCDate(),
    });
  }

  static sort(values: Date[]): Date[] { return c.sort(values); }
  static min (values: Date[]): Date   { return c.min(values);  }
  static max (values: Date[]): Date   { return c.max(values);  }

  // Only whole days are applied: the duration's sub-day part is discarded.
  add (duration: Duration): Date { return new Date(fromEpochDay(this['~epochDay'] + duration.days)); }
  sub (duration: Duration): Date { return new Date(fromEpochDay(this['~epochDay'] - duration.days)); }
  diff(other: Date): Duration    { return Duration.days(other['~epochDay'] - this['~epochDay']);     } // other - this

  compare(other: Date): c.Order {
    return this['~epochDay'] < other['~epochDay'] ? -1
         : this['~epochDay'] > other['~epochDay'] ? 1
         : 0;
  }

  beginningOf(unit: 'year' | 'month'): Date {
    return unit === 'year'
      ? new Date({ year: this.year, month: 1,          day: 1 })
      : new Date({ year: this.year, month: this.month, day: 1 });
  }

  endOf(unit: 'year' | 'month'): Date {
    return unit === 'year'
      ? new Date({ year: this.year, month: 12,         day: 31                                 })
      : new Date({ year: this.year, month: this.month, day: daysInMonth(this.year, this.month) });
  }

  toString(): string { return unparse(this); }
    toJSON(): string { return unparse(this); }

  [Symbol.for('nodejs.util.inspect.custom')](): string { return `Date<${this.toString()}>`; }
}

export const today = Date.today.bind(Date);

// // // // // // // // // // // // // // // // // // // // // // // // // // //
// PRIVATE                                                                    //
// // // // // // // // // // // // // // // // // // // // // // // // // // //

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const isLeapYear  = (year: number): boolean => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
const daysInMonth = (year: number, month: number): number =>
    month === 2 && isLeapYear(year) ? 29
  : month === 2                     ? 28
  : month === 4                     ? 30
  : month === 6                     ? 30
  : month === 9                     ? 30
  : month === 11                    ? 30
  : 31;

const validate = (c: Components): Components =>
    !Number.isInteger(c.year)  || c.year  < 0 || c.year  > 9999                         ? u.raise(new RangeError(`Invalid year: ${c.year} (expected 0..9999)`))
  : !Number.isInteger(c.month) || c.month < 1 || c.month > 12                           ? u.raise(new RangeError(`Invalid month: ${c.month} (expected 1..12)`))
  : !Number.isInteger(c.day)   || c.day   < 1 || c.day   > daysInMonth(c.year, c.month) ? u.raise(new RangeError(`Invalid day: ${c.day} (expected 1..${daysInMonth(c.year, c.month)} for ${pad(c.year, 4)}-${pad(c.month, 2)})`))
  : { year: c.year, month: c.month, day: c.day };

const parse = (value: string): Components => {
  const match = ISO_DATE.exec(value);

  if (!match) throw new SyntaxError(`Invalid ISO 8601 date: ${JSON.stringify(value)}`);

  const [, year, month, day] = match;

  return { year: Number(year), month: Number(month), day: Number(day) };
};

const pad     = (n: number, width: number): string => String(n).padStart(width, '0');
const unparse = (value: Date): string => `${pad(value.year, 4)}-${pad(value.month, 2)}-${pad(value.day, 2)}`;

// Proleptic Gregorian calendar <-> days since 1970-01-01, using integer math
// only. See https://howardhinnant.github.io/date_algorithms.html
const toEpochDay = ({ year, month, day }: Components): number => {
  const y   = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;                                                      // [0, 399]
  const doy = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1; // [0, 365]
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;      // [0, 146096]

  return era * 146_097 + doe - 719_468;
};

const fromEpochDay = (epochDay: number): Components => {
  const z     = epochDay + 719_468;
  const era   = Math.floor(z / 146_097);
  const doe   = z - era * 146_097;                                                                        // [0, 146096]
  const yoe   = Math.floor((doe - Math.floor(doe / 1_460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365); // [0, 399]
  const doy   = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));                         // [0, 365]
  const mp    = Math.floor((5 * doy + 2) / 153);                                                          // [0, 11]
  const day   = doy - Math.floor((153 * mp + 2) / 5) + 1;                                                 // [1, 31]
  const month = mp < 10 ? mp + 3 : mp - 9;                                                                // [1, 12]

  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day };
};
