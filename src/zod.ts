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

export const coerce = {
  ...zod.coerce,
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
