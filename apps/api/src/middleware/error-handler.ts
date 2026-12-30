import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors.js";

/**
 * One JSON line per unexpected error. The query string and the database's `detail` are
 * left out because they can hold personal data.
 */
function logError(error: unknown, req: Request) {
  const { code, message, stack } = (error ?? {}) as Partial<Error> & { code?: unknown };
  console.error(
    JSON.stringify({
      level: "error",
      time: new Date().toISOString(),
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      code,
      message: message ?? String(error),
      stack,
    }),
  );
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (res.headersSent) {
    next(error);
    return;
  }

  const bodyErrorType = (error as { type?: unknown } | null)?.type;
  if (bodyErrorType === "entity.parse.failed") {
    error = new AppError(400, "MALFORMED_JSON", "The request body is not valid JSON.");
  } else if (bodyErrorType === "entity.too.large") {
    error = new AppError(413, "PAYLOAD_TOO_LARGE", "The request body is too large.");
  }

  if (error instanceof AppError) {
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
        requestId: req.requestId,
      },
    });
    return;
  }

  logError(error, req);
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "Something went wrong.",
      details: [],
      requestId: req.requestId,
    },
  });
}
