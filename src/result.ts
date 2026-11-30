import { RuntimeError } from './errors.js';
import { raise } from './utils.js';

export type Result<T = void, E = void> = Result.Ok<T> | Result.Error<E>;

export namespace Result {
  const KIND = Symbol.for('kind');
  const OK = Symbol.for('result:ok');
  const ERROR = Symbol.for('result:error');

  export type Ok<T = void> = { [KIND]: typeof OK, unwrap: () => T };
  export type Error<T = void> = { [KIND]: typeof ERROR, unwrap: () => T };

  export const ok: {
    (): Ok<void>;
    <T extends true>(value: T): Ok<true>;
    <T extends false>(value: T): Ok<false>;
    <T extends number>(value: T): Ok<T>;
    <T extends string>(value: T): Ok<T>;
    <T>(value: T): Ok<T>;
  } = <T>(value?: T): Ok<T> => ({ [KIND]: OK, unwrap: () => value as T });

  export const error: {
    (): Error<void>;
    <T extends true>(value: T): Error<true>;
    <T extends false>(value: T): Error<false>;
    <T extends number>(value: T): Error<T>;
    <T extends string>(value: T): Error<T>;
    <T>(value: T): Error<T>;
  } = <T>(value?: T): Error<T> => ({ [KIND]: ERROR, unwrap: () => value as T });

  export const isOk = <T>(result: Ok<T> | Error): result is Ok<T> => result[KIND] === OK;
  export const isError = <E>(result: Error<E> | Ok): result is Error<E> => result[KIND] === ERROR;

  export const match = <T, E, S, U>(result: Result<T, E>, cases: {
    ok: (value: T) => S;
    error: (value: E) => U;
  }) =>
      isOk(result) ? cases.ok(result.unwrap())
    : isError(result) ? cases.error(result.unwrap())
    : raise(new RuntimeError('Unreachable'));
}
