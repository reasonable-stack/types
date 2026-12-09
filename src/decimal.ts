import * as c from './compare';
import * as u from './utils';

export type Rounding = 'down' | 'up' | 'half_up' | 'half_down' | 'half_even' | 'ceiling' | 'floor';
type Format = 'normal' | 'scientific' | 'raw' | 'xsd';
type Components = { sign: 1 | -1, coef: bigint, exp: number };

// significant digits kept by inexact `div` and `sqrt`, Elixir's default context precision
const PRECISION = 34;

// Elixir's default context exponent limits, so a hostile `1e999999999` can't allocate a huge bigint
const MIN_EXP = -6176;
const MAX_EXP = 6144;

const DECIMAL = /^([+-]?)(?:(\d{1,})(?:\.(\d{0,}))?|\.(\d{1,}))(?:[eE]([+-]?\d{1,}))?$/;

export class Decimal {
  public readonly sign: 1 | -1;
  public readonly coef: bigint; // >= 0n
  public readonly exp:  number; // value = sign * coef * 10 ** exp

  constructor(components: Components) {
    const { sign, coef, exp } = validate(components);

    this.sign = sign;
    this.coef = coef;
    this.exp  = exp;
  }

  // numbers are read from their shortest string form, so `0.1` is exactly `0.1`
  static from(value: Decimal | number | bigint | string): Decimal {
    return value instanceof Decimal    ? value
         : typeof value === 'bigint'   ? make(value, 0)
         : typeof value === 'string'   ? parse(value)
         : !Number.isFinite(value)     ? u.raise(new RangeError(`Cannot convert ${value} to a decimal`))
         :                               parse(String(value));
  }

  static sort(values: Decimal[]): Decimal[] { return c.sort(values); }
  static min (values: Decimal[]): Decimal   { return c.min(values);  }
  static max (values: Decimal[]): Decimal   { return c.max(values);  }

  add(other: Decimal): Decimal {
    const [a, b, exp] = align(this, other);

    return make(a + b, exp);
  }

  sub (other: Decimal): Decimal { return this.add(other.negate()); }
  mult(other: Decimal): Decimal { return make(signed(this) * signed(other), this.exp + other.exp); }

  // exact when the quotient fits in 34 digits, otherwise rounded half up to 34 significant digits
  div(other: Decimal): Decimal {
    if (other.coef === 0n) throw new RangeError('Division by zero');

    const ideal = this.exp - other.exp;

    if (this.coef === 0n) return make(0n, ideal);

    const sign = this.sign * other.sign < 0 ? -1n : 1n;

    // the floored quotient has PRECISION or PRECISION + 1 digits at this exponent
    let exp = ideal + digitsOf(this.coef) - digitsOf(other.coef) - PRECISION;
    let [n, d] = fraction(this, other, exp);

    if (digitsOf(n / d) > PRECISION) [n, d] = fraction(this, other, ++exp);

    let coef = roundRational(n, d, 'half_up');

    // rounding up carried into an extra digit, e.g. 9.99… → 10.0…
    if (digitsOf(coef) > PRECISION) {
      coef /= 10n;
      exp  += 1;
    }

    return n % d === 0n
      ? make(...reduce(sign * coef, exp, ideal))
      : make(sign * coef, exp);
  }

  // has the sign of `this`, so `a = b * q + a.rem(b)` where `q` is the quotient truncated to an integer
  rem(other: Decimal): Decimal {
    if (other.coef === 0n) throw new RangeError('Division by zero');

    const [x, y, exp] = align(this, other);

    return make(x % y, exp);
  }

  negate(): Decimal { return make(-signed(this), this.exp); }
  abs   (): Decimal { return make(this.coef, this.exp);     }

  // exact when the root fits in 34 digits, otherwise rounded half up to 34 significant digits
  sqrt(): Decimal {
    if (this.isNegative()) throw new RangeError('Cannot take the square root of a negative decimal');

    const ideal = Math.floor(this.exp / 2);

    if (this.coef === 0n) return make(0n, ideal);

    // an even exponent, so it can be halved
    const odd  = this.exp % 2 !== 0;
    const coef = odd ? this.coef * 10n : this.coef;
    const exp  = odd ? this.exp - 1    : this.exp;

    // enough zeros for the root to have at least PRECISION + 1 digits
    const k      = Math.max(0, PRECISION + 1 - Math.floor(digitsOf(coef) / 2));
    const scaled = coef * pow10(2 * k);
    const root   = isqrt(scaled);
    const exact  = root * root === scaled;

    // drop the digits past PRECISION; an inexact root is between `root` and `root + 1`
    const drop      = Math.max(0, digitsOf(root) - PRECISION);
    let   result    = roundRational(exact ? root : 2n * root + 1n, (exact ? 1n : 2n) * pow10(drop), 'half_up');
    let   resultExp = exp / 2 - k + drop;

    if (digitsOf(result) > PRECISION) {
      result    /= 10n;
      resultExp += 1;
    }

    return exact && result * pow10(drop) === root
      ? make(...reduce(result, resultExp, ideal))
      : make(result, resultExp);
  }

  // quantizes to exactly `places` fraction digits, a negative `places` rounds to tens, hundreds, …
  round(places = 0, mode: Rounding = 'half_up'): Decimal {
    if (!Number.isInteger(places)) throw new RangeError(`places must be an integer, got ${places}`);

    const exp = -places;

    return this.exp >= exp
      ? make(signed(this) * pow10(this.exp - exp), exp)
      : make(roundRational(signed(this), pow10(exp - this.exp), mode), exp);
  }

  // drops trailing zeros, e.g. `1.500` → `1.5` and `0.00` → `0`
  normalize(): Decimal {
    return this.coef === 0n ? make(0n, 0) : make(...reduce(signed(this), this.exp, MAX_EXP));
  }

  // the number of digits after the decimal point, trailing zeros included
  scale(): number { return Math.max(0, -this.exp); }

  compare(other: Decimal): c.Order {
    const [a, b] = align(this, other);

    return a < b ? -1
         : a > b ? 1
         : 0;
  }

  eq (other: Decimal): boolean { return this.compare(other) === 0;  }
  gt (other: Decimal): boolean { return this.compare(other) === 1;  }
  lt (other: Decimal): boolean { return this.compare(other) === -1; }
  gte(other: Decimal): boolean { return this.compare(other) !== -1; }
  lte(other: Decimal): boolean { return this.compare(other) !== 1;  }

  isInteger (): boolean { return this.exp >= 0 || this.coef % pow10(-this.exp) === 0n; }
  isPositive(): boolean { return this.sign > 0 && this.coef !== 0n;                    }
  isNegative(): boolean { return this.sign < 0;                                        }

  toBigInt(): bigint {
    return !this.isInteger() ? u.raise(new RangeError(`Cannot convert ${this} to a bigint without losing precision`))
         : this.exp >= 0     ? signed(this) * pow10(this.exp)
         :                     signed(this) / pow10(-this.exp);
  }

  // the nearest number, so it may lose precision
  toNumber(): number { return Number(this.toString('raw')); }

  toString(format: Format = 'normal'): string {
    const sign   = this.sign < 0 ? '-' : '';
    const digits = this.coef.toString();

    if (format === 'raw') return `${sign}${digits}${this.exp === 0 ? '' : `E${this.exp}`}`;

    if (format === 'xsd') {
      const normal = this.normalize().toString('normal');

      return normal.includes('.') ? normal : `${normal}.0`;
    }

    // as in the General Decimal Arithmetic `to-scientific-string`
    const adjusted = this.exp + digits.length - 1;

    if (format === 'scientific' && (this.exp > 0 || adjusted < -6)) {
      const mantissa = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;

      return `${sign}${mantissa}E${adjusted < 0 ? '-' : '+'}${Math.abs(adjusted)}`;
    }

    if (this.exp >= 0) return this.coef === 0n ? '0' : `${sign}${digits}${'0'.repeat(this.exp)}`;

    const padded = digits.padStart(-this.exp + 1, '0');

    return `${sign}${padded.slice(0, this.exp)}.${padded.slice(this.exp)}`;
  }

  toJSON(): string { return this.toString(); }

  [Symbol.for('nodejs.util.inspect.custom')](): string { return `Decimal<${this.toString()}>`; }
}

const validate = ({ sign, coef, exp }: Components): Components =>
    sign !== 1 && sign !== -1                                ? u.raise(new RangeError(`sign must be 1 or -1, got ${sign}`))
  : typeof coef !== 'bigint' || coef < 0n                    ? u.raise(new RangeError(`coef must be a non-negative bigint, got ${coef}`))
  : !Number.isInteger(exp) || exp < MIN_EXP || exp > MAX_EXP ? u.raise(new RangeError(`exp must be an integer between ${MIN_EXP} and ${MAX_EXP}, got ${exp}`))
  : { sign: coef === 0n ? 1 : sign, coef, exp }; // no negative zero

const parse = (value: string): Decimal => {
  const match = DECIMAL.exec(value);

  if (!match) throw new SyntaxError(`Invalid decimal: ${JSON.stringify(value)}`);

  const [, sign, integer = '', fraction = match[4] ?? '', , exponent = '0'] = match;
  const coef = BigInt(`${integer}${fraction}` || '0');

  return make(sign === '-' ? -coef : coef, Number(exponent) - fraction.length);
};

const pow10    = (n: number): bigint => 10n ** BigInt(n);
const abs      = (n: bigint): bigint => n < 0n ? -n : n;
const digitsOf = (n: bigint): number => abs(n).toString().length;
const signed   = (d: Decimal): bigint => d.sign < 0 ? -d.coef : d.coef;

// a decimal from a signed coefficient, throws a RangeError when the exponent is out of range
const make = (coef: bigint, exp: number): Decimal => new Decimal({ sign: coef < 0n ? -1 : 1, coef: abs(coef), exp });

// both coefficients at the smaller exponent
const align = (a: Decimal, b: Decimal): [bigint, bigint, number] => {
  const exp = Math.min(a.exp, b.exp);

  return [signed(a) * pow10(a.exp - exp), signed(b) * pow10(b.exp - exp), exp];
};

// |a / b| / 10 ** exp, as a fraction
const fraction = (a: Decimal, b: Decimal, exp: number): [bigint, bigint] => {
  const shift = a.exp - b.exp - exp;

  return shift >= 0
    ? [a.coef * pow10(shift), b.coef]
    : [a.coef, b.coef * pow10(-shift)];
};

// rounds `n / d` (with `d > 0n`) to an integer
const roundRational = (n: bigint, d: bigint, mode: Rounding): bigint => {
  const q = n / d;
  const r = n % d;

  if (r === 0n) return q;

  const step = n < 0n ? -1n : 1n;
  const half = 2n * abs(r) < d ? -1 : 2n * abs(r) > d ? 1 : 0;

  const away =
      mode === 'down'      ? false
    : mode === 'up'        ? true
    : mode === 'ceiling'   ? step > 0n
    : mode === 'floor'     ? step < 0n
    : half !== 0           ? half > 0
    : mode === 'half_up'   ? true
    : mode === 'half_down' ? false
    : q % 2n !== 0n; // half_even

  return away ? q + step : q;
};

// drops trailing zeros from `coef` while `exp` stays at or below `ideal`
const reduce = (coef: bigint, exp: number, ideal: number): [bigint, number] => {
  while (exp < ideal && coef !== 0n && coef % 10n === 0n) {
    coef /= 10n;
    exp  += 1;
  }

  return [coef, exp];
};

// integer square root, floored
const isqrt = (n: bigint): bigint => {
  if (n < 2n) return n;

  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));

  for (let y = (x + n / x) >> 1n; y < x; y = (x + n / x) >> 1n) x = y;

  return x;
};
