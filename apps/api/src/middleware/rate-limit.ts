import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors.js";

/** In-memory, per-process limiter keyed by client IP. */
export function rateLimit(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  let lastSweep = Date.now();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? "unknown";
    const now = Date.now();

    if (now - lastSweep >= windowMs) {
      for (const [ip, times] of hits) {
        if (now - times[times.length - 1] >= windowMs) {
          hits.delete(ip);
        }
      }
      lastSweep = now;
    }

    const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);

    if (recent.length >= limit) {
      res.setHeader("Retry-After", Math.ceil((recent[0] + windowMs - now) / 1000));
      next(new AppError(429, "RATE_LIMITED", "Too many requests. Try again later."));
      return;
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
