import type { z } from 'zod';

/** An error whose message is safe to show to the person using the app. */
export class AppError extends Error {
  constructor(readonly statusCode: number, message: string, readonly field?: string) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, `That ${what} no longer exists.`);

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new AppError(400, issue?.message ?? 'That request is not valid.', issue?.path.join('.') || undefined);
}
