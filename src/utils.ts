const take =
  <T extends u.comparable<T>>(target: u.diff) =>
    (acc: T, current: T) =>
      current.compare(acc) === target ? current : acc;

export namespace u {
  export type comparable<T> = { compare(other: T): diff };
  export type ctor<T>       = new (...args: any[]) => T;
  export type diff      = -1 | 0 | 1;
  export type expand<T> = T extends object ? { [K in keyof T]: T[K] }
                        : never;
  export type unwrap<T> = T extends Array<infer S>   ? S
                        : T extends Set<infer S>     ? S
                        : T extends WeakSet<infer S> ? S
                        : never;

export const sort = <T extends comparable<T>>(values: T[]): T[] =>
  values.sort((a, b) => a.compare(b));

export const min = <T extends comparable<T>>(values: T[], error: string = 'cannot get the min of an empty list'): T =>
    values.length === 0 ? raise(new RangeError(error))
  : values.reduce(take(-1));

export const max = <T extends comparable<T>>(values: T[], error: string = 'cannot get the max of an empty list'): T =>
    values.length === 0 ? raise(new RangeError(error))
  : values.reduce(take(1));

  export const raise = (error: Error | string | unknown): never => {
    if (error instanceof Error)    throw error;
    if (typeof error === 'string') throw new Error(error);
                                   throw new Error('Unknown error');
  };

  export const trunc = Math.trunc.bind(Math);
}
