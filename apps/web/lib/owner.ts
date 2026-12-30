"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest, errorMessage } from "./api";
import type { CustomerBooking } from "./booking";
import { getAccessToken } from "./supabase/client";

export type OwnerBusiness = { name: string; slug: string; timezone: string };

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

export async function ownerRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
  } = {},
) {
  const token = await getAccessToken();
  if (!token) {
    throw new Error("Sign in as a business owner to use this page.");
  }
  return apiRequest<T>(`/api/v1/owner${path}`, { ...options, token });
}

/** Loads owner data for a page. State is cleared when the page is hidden. */
export function useOwnerData<T>(path: string) {
  const [state, setState] = useState<{ data: T | null; error: string }>({
    data: null,
    error: "",
  });

  useEffect(() => {
    let cancelled = false;
    ownerRequest<T>(path)
      .then((data) => {
        if (!cancelled) setState({ data, error: "" });
      })
      .catch((caught: unknown) => {
        if (!cancelled) setState({ data: null, error: errorMessage(caught) });
      });
    return () => {
      cancelled = true;
      setState({ data: null, error: "" });
    };
  }, [path]);

  const setData = useCallback((data: T) => setState({ data, error: "" }), []);
  return { ...state, setData };
}
