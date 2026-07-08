import type { Response } from 'express';
import { ZodError } from 'zod';

export abstract class BaseController {
  protected handleSuccess<T>(res: Response, data: T, statusCode = 200): void {
    res.status(statusCode).json({ ok: true, data });
  }

  protected handleError(error: unknown, res: Response, context: string): void {
    if (error instanceof ZodError) {
      res.status(400).json({
        ok: false,
        error: {
          code: 'validation_error',
          message: `Invalid request for ${context}.`,
          details: error.flatten(),
        },
      });
      return;
    }

    // Log actual error for debugging (otherwise 500s are invisible)
    console.error(`[server-v4] Unhandled error in "${context}":`, error instanceof Error ? error.message : error);
    if (error instanceof Error && error.stack) {
      console.error(error.stack);
    }

    res.status(500).json({
      ok: false,
      error: {
        code: 'internal_error',
        message: `Failed to ${context}.`,
      },
    });
  }
}
