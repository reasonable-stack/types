import { DateTime } from './datetime.js';
import { Duration } from './duration.js';
import { Decimal } from './decimal.js';
import { Date } from './date.js';
import { Time } from './time.js';
import * as zod from 'zod/v4';
import { u } from './utils.js';

const parseable = <T, S extends zod.ZodType>(type: u.ctor<T> & { from: (value: zod.input<S>) => T }, schema: S) =>
  schema.transform((value, ctx) => {
    try {
      return type.from(value as zod.input<S>);
    } catch (error) {
      ctx.addIssue({ code: 'custom', message: (error as Error).message });

      return zod.NEVER;
    }
  });

// everything zod has, except for what's redefined below
export * from 'zod/v4';

export const date     = () => zod.instanceof(Date);
export const datetime = () => zod.instanceof(DateTime);
export const decimal  = () => zod.instanceof(Decimal);
export const duration = () => zod.instanceof(Duration);
export const time     = () => zod.instanceof(Time);

export const coerce = {
  ...zod.coerce,
  date:     () => zod.union([date(),     parseable(Date, zod.string())]),
  datetime: () => zod.union([datetime(), parseable(DateTime, zod.string())]),
  decimal:  () => zod.union([decimal(),  parseable(Decimal, zod.union([zod.string(), zod.number(), zod.bigint()]))]),
  duration: () => zod.union([duration(), parseable(Duration, zod.string())]),
  time:     () => zod.union([time(),     parseable(Time, zod.string())]),
};

export type ZodIssue = zod.core.$ZodIssue;
