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

export const ownerOnboardingSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use lowercase letters, numbers, and hyphens.",
    ),
  phone: z.string().trim().min(7).max(32),
  email: z.string().trim().email().optional(),
  description: z.string().trim().max(2000).optional(),
  address: z.string().trim().max(300).optional(),
  timezone: z.string().trim().min(1).default(DEFAULT_BUSINESS_TIMEZONE),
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
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Use lowercase letters, numbers, and hyphens.",
      )
      .optional(),
    phone: z.string().trim().min(7).max(32).optional(),
    email: z.string().trim().email().nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    timezone: z.string().trim().min(1).optional(),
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
  businessSlug: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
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

export type BookingStatus =
  "pending" | "confirmed" | "rejected" | "in_progress" | "completed" | "cancelled";

export type CustomerBooking = {
  id: string;
  status: BookingStatus;
  canCancel: boolean;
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
