import type { NextFunction, Request, Response } from "express";

export function requestId(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header("x-request-id");
  // The id is logged and echoed back, so only accept a short, plain value.
  req.requestId =
    incoming && /^[\w.-]{1,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader("x-request-id", req.requestId);
  next();
}
