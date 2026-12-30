import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors.js";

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

  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "Something went wrong.",
      details: [],
      requestId: req.requestId,
    },
  });
}
