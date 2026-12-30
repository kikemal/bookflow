import type { DayHours } from "@bookflow/shared";
import type { ApprovalContext } from "../../db/booking-repository.js";
import { AppError } from "../../errors.js";
import { assertTransition } from "./booking-transitions.js";

type Period = { startsAt: string; endsAt: string };

/** Wall-clock date, weekday (0 is Sunday), and HH:MM:SS time in `timeZone`. */
export function localParts(instant: number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(instant)
      .map((part) => [part.type, part.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    date,
    weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
    time: `${parts.hour}:${parts.minute}:${parts.second}`,
  };
}

/** True when the whole job fits in one day's hours. A missing day is closed. */
export function fitsHours(
  hours: DayHours[],
  start: number,
  end: number,
  timeZone: string,
) {
  const from = localParts(start, timeZone);
  const to = localParts(end, timeZone);
  const day = hours.find((item) => item.weekday === from.weekday);
  return Boolean(
    day?.isOpen &&
    day.start &&
    day.end &&
    from.date === to.date &&
    from.time >= `${day.start}:00` &&
    to.time <= `${day.end}:00`,
  );
}

/** Touching periods do not overlap: one job may start when another ends. */
export function overlaps(periods: Period[], start: number, end: number) {
  return periods.some(
    (period) => Date.parse(period.startsAt) < end && Date.parse(period.endsAt) > start,
  );
}

export function scheduleConflict(message: string) {
  return new AppError(409, "SCHEDULE_CONFLICT", message);
}

/**
 * Every rule for confirming a booking. The repository calls this inside the approval
 * transaction, after locking the booking and the cleaner.
 */
export function planApproval(
  context: ApprovalContext,
  scheduledStartAt: string,
  now = Date.now(),
) {
  const { booking, cleaner } = context;
  assertTransition(booking.status, "confirmed");
  if (!cleaner) {
    throw new AppError(404, "CLEANER_NOT_FOUND", "Cleaner not found.");
  }
  if (!cleaner.isActive) {
    throw new AppError(409, "CLEANER_INACTIVE", "This cleaner is deactivated.");
  }

  const start = Date.parse(scheduledStartAt);
  const end = start + booking.durationMinutesSnapshot * 60_000;
  if (start <= now) {
    throw new AppError(422, "SCHEDULE_IN_PAST", "Choose a start time in the future.");
  }
  if (!fitsHours(context.businessHours, start, end, booking.businessTimezone)) {
    throw new AppError(
      422,
      "OUTSIDE_BUSINESS_HOURS",
      "The job does not fit inside the business opening hours for that day.",
    );
  }
  if (!fitsHours(context.cleanerHours, start, end, booking.businessTimezone)) {
    throw new AppError(
      422,
      "OUTSIDE_CLEANER_HOURS",
      "The job does not fit inside this cleaner's working hours for that day.",
    );
  }
  if (overlaps(context.unavailability, start, end)) {
    throw scheduleConflict("This cleaner is unavailable at that time.");
  }
  if (overlaps(context.activeJobs, start, end)) {
    throw scheduleConflict("This cleaner already has a job at that time.");
  }

  return {
    scheduledStartAt: new Date(start).toISOString(),
    scheduledEndAt: new Date(end).toISOString(),
  };
}
