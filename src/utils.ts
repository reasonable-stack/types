export const raise = (error: Error | string | unknown): never => {
  if (error instanceof Error) throw error;
  if (typeof error === 'string') throw new Error(error);
  throw new Error('Unknown error');
};

export const trunc = (n: number): number => Math.trunc(n);
