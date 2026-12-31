import type { ErrorHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ZodError } from 'zod';

/**
 * Structured global error handler following Hono best practices.
 * Differentiates HTTPException, ZodError, and unexpected runtime failures.
 */
export const errorHandler: ErrorHandler = (err, c) => {
  const requestId = c.get('requestId' as never) as string | undefined;

  if (err instanceof HTTPException) {
    return c.json(
      {
        error: err.message,
        code: err.status,
        ...(requestId ? { requestId } : {}),
      },
      err.status,
    );
  }

  if (err instanceof ZodError) {
    return c.json(
      {
        error: 'Payload inválido.',
        code: 400,
        details: err.flatten(),
        ...(requestId ? { requestId } : {}),
      },
      400,
    );
  }

  console.error(`[API Error] ${c.req.method} ${c.req.path}`, err);
  return c.json(
    {
      error: 'Erro interno do servidor.',
      code: 500,
      ...(requestId ? { requestId } : {}),
    },
    500,
  );
};
