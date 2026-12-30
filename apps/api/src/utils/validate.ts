import type { z } from "zod";
import { AppError } from "../errors.js";

export function parse<T>(schema: z.ZodType<T>, value: unknown, status = 422): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(
      status,
      "VALIDATION_ERROR",
      "Please check the submitted information.",
      parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
  return parsed.data;
}
