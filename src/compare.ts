import * as u from './utils';

export type Comparable<T> = { compare(other: T): Order };
export type Order         = -1 | 0 | 1;

export const sort = <T extends Comparable<T>>(values: T[]): T[] => values.sort((a, b) => a.compare(b));

export const min = <T extends Comparable<T>>(values: T[]): T => values.length === 0
  ? u.raise(new RangeError('cannot get the min of an empty list'))
  : values.reduce((min, value) => value.compare(min) === -1 ? value : min);

export const max = <T extends Comparable<T>>(values: T[]): T => values.length === 0
  ? u.raise(new RangeError('cannot get the max of an empty list'))
  : values.reduce((max, value) => value.compare(max) === 1 ? value : max);
