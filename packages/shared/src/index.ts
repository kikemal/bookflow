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
