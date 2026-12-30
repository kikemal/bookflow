"use client";

import { authorizedRequest, useApiData, type RequestOptions } from "./api-data";
import type { CustomerBooking } from "./booking";

export type OwnerBusiness = {
  name: string;
  slug: string;
  timezone: string;
  currency: string;
};

export type Cleaner = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  isActive: boolean;
  hasLogin: boolean;
};

export type DayHours = {
  weekday: number;
  isOpen: boolean;
  start: string | null;
  end: string | null;
};

export type Unavailability = {
  id: string;
  startsAt: string;
  endsAt: string;
  reason: string | null;
};

export type OwnerBooking = Omit<
  CustomerBooking,
  "canCancel" | "canRequestCancellation"
> & {
  customerPhone: string;
  customerEmail: string | null;
  cleaner: { id: string; fullName: string } | null;
  payment: {
    status: "paid" | "unpaid";
    amountMinor: number;
    currency: string;
    method: string | null;
    paidAt: string | null;
  } | null;
};

export type OwnerSummary = {
  bookings: {
    pending: number;
    confirmed: number;
    inProgress: number;
    completed: number;
    cancellationRequests: number;
  };
  paid: { currency: string; amountMinor: number; count: number }[];
};

export type BookingHistoryEntry = {
  fromStatus: string | null;
  toStatus: string;
  changedByRole: string;
  note: string | null;
  createdAt: string;
};

export type OwnerBookingDetail = {
  booking: OwnerBooking;
  history: BookingHistoryEntry[];
};

export const weekdayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function ownerRequest<T>(path: string, options?: RequestOptions) {
  return authorizedRequest<T>(`/owner${path}`, options);
}

export function useOwnerData<T>(path: string) {
  return useApiData<T>(`/owner${path}`);
}
