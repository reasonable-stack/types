import { DateTime } from './datetime.js';
import { Duration } from './duration.js';
import { Decimal } from './decimal.js';
import { Date } from './date.js';
import { Time } from './time.js';
import { u } from './utils.js';
import * as zod from 'zod/v4';

// everything zod has, except for what's redefined below
export * from 'zod/v4';

export const date     = () => zod.instanceof(Date);
export const datetime = () => zod.instanceof(DateTime);
export const decimal  = () => zod.instanceof(Decimal);
export const duration = () => zod.instanceof(Duration);
export const time     = () => zod.instanceof(Time);

const cboolean = zod.union([
  zod.boolean(),
  zod.int()
     .min(0)
     .max(1),
  zod.string()
     .toLowerCase()
     .pipe(zod.enum(['true', 'false', '1', '0'])),
]).transform((value) => {
  return typeof value === 'boolean' ? value
        : typeof value === 'string' ? ['true', '1'].includes(value)
        : value === 1;
});

export const coerce = {
  ...zod.coerce,
  boolean:  () => cboolean,
  date:     () => coerceable(Date,     [zod.string()]),
  datetime: () => coerceable(DateTime, [zod.string()]),
  decimal:  () => coerceable(Decimal,  [zod.string(), zod.number(), zod.bigint()]),
  duration: () => coerceable(Duration, [zod.string()]),
  time:     () => coerceable(Time,     [zod.string()]),
};

export type ZodIssue = zod.core.$ZodIssue;

const coerceable = <
  T extends zod.util.Class,
  S extends zod.ZodType,
>(ctor: u.ctor<T> & { from: (value: zod.input<S>) => T }, schemas: readonly S[]) =>
  zod.union([zod.instanceof(ctor), ...schemas]).transform((value, ctx) => {
    try {
      return ctor.from(value as zod.input<S>);
    } catch (error) {
      return ctx.addIssue({ code: 'custom', message: (error as Error).message }) as never;
    }
  });
