import type { BookingStatus } from "@bookflow/shared";
import { AppError } from "../../errors.js";

/** The only status changes that exist. Statuses with no entries are final. */
export const allowedTransitions: Record<BookingStatus, readonly BookingStatus[]> = {
  pending: ["confirmed", "rejected", "cancelled"],
  confirmed: ["in_progress", "cancelled"],
  in_progress: ["completed"],
  completed: [],
  rejected: [],
  cancelled: [],
};

export function canTransition(from: BookingStatus, to: BookingStatus) {
  return allowedTransitions[from].includes(to);
}

const actions: Partial<Record<BookingStatus, string>> = {
  confirmed: "approved",
  rejected: "rejected",
  cancelled: "cancelled",
  in_progress: "started",
};

export function assertTransition(from: BookingStatus, to: BookingStatus) {
  if (!canTransition(from, to)) {
    throw new AppError(
      409,
      "INVALID_BOOKING_TRANSITION",
      `A booking that is ${from.replace("_", " ")} cannot be ${actions[to] ?? to}.`,
    );
  }
}
