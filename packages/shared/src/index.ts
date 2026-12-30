import { z } from "zod";

export const APP_NAME = "BookFlow";

export const DEFAULT_BUSINESS_TIMEZONE = "Africa/Addis_Ababa";
export const DEFAULT_BUSINESS_CURRENCY = "ETB";

export type HealthStatus = {
  status: "ok";
  service: "api" | "web";
};

export type AppRole = "owner" | "cleaner" | "customer" | "authenticated";

export type Membership = {
  userId: string;
  role: AppRole;
  businessId: string | null;
  cleanerId: string | null;
  customerId: string | null;
};

/** Offsets such as "+03:00" are rejected: Postgres reads their sign the other way. */
export function isIanaTimezone(value: string) {
  if (!/^[A-Za-z]/.test(value)) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const timezoneSchema = z
  .string()
  .trim()
  .max(64)
  .refine(isIanaTimezone, "Use a timezone name such as Africa/Addis_Ababa.");

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and hyphens.");

export const ownerOnboardingSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  phone: z.string().trim().min(7).max(32),
  email: z.string().trim().max(254).email().optional(),
  description: z.string().trim().max(2000).optional(),
  address: z.string().trim().max(300).optional(),
  timezone: timezoneSchema.default(DEFAULT_BUSINESS_TIMEZONE),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/)
    .default(DEFAULT_BUSINESS_CURRENCY),
});

export type OwnerOnboardingInput = z.infer<typeof ownerOnboardingSchema>;

export const ownerBusinessUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    slug: slugSchema.optional(),
    phone: z.string().trim().min(7).max(32).optional(),
    email: z.string().trim().max(254).email().nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    timezone: timezoneSchema.optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export type OwnerBusinessUpdateInput = z.infer<typeof ownerBusinessUpdateSchema>;

export const serviceCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  priceMinor: z.number().int().nonnegative(),
  durationMinutes: z.number().int().positive(),
});

export type ServiceCreateInput = z.infer<typeof serviceCreateSchema>;

export const serviceUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    priceMinor: z.number().int().nonnegative().optional(),
    durationMinutes: z.number().int().positive().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export type ServiceUpdateInput = z.infer<typeof serviceUpdateSchema>;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const bookingIdSchema = z.string().regex(uuidPattern, "Use a valid booking id.");

export const bookingCreateSchema = z.object({
  businessSlug: slugSchema,
  serviceId: z.string().regex(uuidPattern, "Use a valid service id."),
  // An explicit offset is required so the server's own timezone is never assumed.
  preferredStartAt: z.iso.datetime({
    offset: true,
    error: "Use an ISO 8601 date and time with a timezone offset.",
  }),
  customer: z.object({
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(7).max(32),
    email: z.string().trim().max(254).email().optional(),
  }),
  serviceAddress: z.string().trim().min(5).max(300),
  instructions: z.string().trim().max(2000).optional(),
});

export type BookingCreateInput = z.infer<typeof bookingCreateSchema>;

export const guestAccessSchema = z.object({
  token: z.string().trim().min(20).max(200),
});

export type GuestAccessInput = z.infer<typeof guestAccessSchema>;

export const bookingStatuses = [
  "pending",
  "confirmed",
  "rejected",
  "in_progress",
  "completed",
  "cancelled",
] as const;

export type BookingStatus = (typeof bookingStatuses)[number];

// Postgres has no year 0, which the ISO format allows.
const calendarDateSchema = z.iso
  .date({ error: "Use a date such as 2027-01-31." })
  .refine((value) => value >= "2000-01-01", "Use a date from 2000 or later.");

/** Dates are whole days in the business timezone, and both ends are included. */
export const ownerBookingsQuerySchema = z
  .object({
    status: z.enum(bookingStatuses).optional(),
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: "The end date must not be before the start date.",
    path: ["to"],
  });

export type OwnerBookingsQuery = z.infer<typeof ownerBookingsQuerySchema>;

export const cleanerIdSchema = z.string().regex(uuidPattern, "Use a valid cleaner id.");

export const unavailabilityIdSchema = z
  .string()
  .regex(uuidPattern, "Use a valid unavailability id.");

const cleanerEmailSchema = z.string().trim().toLowerCase().max(254).email();

export const cleanerCreateSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(32),
  /** Needed only if the cleaner will sign in. The account links by verified email. */
  email: cleanerEmailSchema.optional(),
});

export type CleanerCreateInput = z.infer<typeof cleanerCreateSchema>;

export const cleanerUpdateSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().min(7).max(32).optional(),
    email: cleanerEmailSchema.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export type CleanerUpdateInput = z.infer<typeof cleanerUpdateSchema>;

const localTimeSchema = z
  .string()
  .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Use a 24-hour time such as 08:00.");

/** Weekday 0 is Sunday. Times are local to the business timezone. */
const dayHoursSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    isOpen: z.boolean(),
    start: localTimeSchema.nullable(),
    end: localTimeSchema.nullable(),
  })
  .refine(
    (day) =>
      !day.isOpen || (day.start !== null && day.end !== null && day.start < day.end),
    { message: "The start time must be before the end time.", path: ["end"] },
  );

export type DayHours = z.infer<typeof dayHoursSchema>;

export const weeklyHoursSchema = z.object({
  hours: z
    .array(dayHoursSchema)
    .length(7, "Provide all seven days.")
    .refine((days) => new Set(days.map((day) => day.weekday)).size === days.length, {
      message: "Provide each weekday once.",
    }),
});

export const unavailabilityCreateSchema = z
  .object({
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((value) => Date.parse(value.endsAt) > Date.parse(value.startsAt), {
    message: "The end must be after the start.",
    path: ["endsAt"],
  });

const optionalReasonSchema = z.string().trim().max(500).optional();

export const bookingApproveSchema = z.object({
  cleanerId: cleanerIdSchema,
  scheduledStartAt: z.iso.datetime({
    offset: true,
    error: "Use an ISO 8601 date and time with a timezone offset.",
  }),
});

/** Body for reject, cancel, and cancellation requests. An empty body is allowed. */
export const bookingReasonSchema = z
  .object({ reason: optionalReasonSchema })
  .default({});

export const cancellationDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: optionalReasonSchema,
});

export const guestCancellationRequestSchema = guestAccessSchema.extend({
  reason: optionalReasonSchema,
});

export const paymentMethods = ["cash", "bank_transfer", "other"] as const;

export type PaymentMethod = (typeof paymentMethods)[number];

/** `amountMinor` is checked against the booking price. The currency is never accepted. */
export const paymentRecordSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("paid"),
    amountMinor: z.number().int().nonnegative(),
    method: z.enum(paymentMethods),
    paidAt: z.iso.datetime({ offset: true }).optional(),
  }),
  z.object({ status: z.literal("unpaid") }),
]);

export type BookingPayment = {
  status: "paid" | "unpaid";
  amountMinor: number;
  currency: string;
  method: PaymentMethod | null;
  paidAt: string | null;
};

export type OwnerSummary = {
  bookings: {
    pending: number;
    confirmed: number;
    inProgress: number;
    completed: number;
    /** Confirmed bookings with a cancellation request waiting for the owner. */
    cancellationRequests: number;
  };
  /** One entry per currency, because a business can change its currency. */
  paid: { currency: string; amountMinor: number; count: number }[];
};

export type CleanerJob = {
  id: string;
  status: BookingStatus;
  businessName: string;
  timezone: string;
  serviceName: string;
  scheduledStartAt: string;
  scheduledEndAt: string | null;
  durationMinutes: number;
  customerName: string;
  address: string;
  instructions: string | null;
  cancellationRequested: boolean;
};

export type CancellationRequest = {
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  decisionReason: string | null;
  requestedAt: string;
  decidedAt: string | null;
};

export type BookingHistoryEntry = {
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  changedByRole: string;
  note: string | null;
  createdAt: string;
};

export type CustomerBooking = {
  id: string;
  status: BookingStatus;
  canCancel: boolean;
  canRequestCancellation: boolean;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  cancellationRequest: CancellationRequest | null;
  businessName: string;
  timezone: string;
  serviceName: string;
  preferredStartAt: string;
  preferredEndAt: string;
  priceMinor: number;
  currency: string;
  durationMinutes: number;
  address: string;
  instructions: string | null;
  customerName: string;
  createdAt: string;
};
