"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiRequest, errorMessage } from "@/lib/api";
import type { CustomerBooking } from "@/lib/booking";
import { getAccessToken } from "@/lib/supabase/client";
import { BookingDetails } from "../booking-details";

export function CustomerBookingPanel({ bookingId }: { bookingId: string }) {
  const [booking, setBooking] = useState<CustomerBooking | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState("");
  const path = `/api/v1/customer/bookings/${encodeURIComponent(bookingId)}`;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const token = await getAccessToken();
        if (!token) {
          if (!cancelled) setSignedOut(true);
          return;
        }
        const data = await apiRequest<{ booking: CustomerBooking }>(path, { token });
        if (!cancelled) setBooking(data.booking);
      } catch (caught) {
        if (!cancelled) setError(errorMessage(caught));
      }
    }
    void load();
    return () => {
      cancelled = true;
      setBooking(null);
      setSignedOut(false);
      setError("");
    };
  }, [path]);

  async function act(action: "cancel" | "cancellation-requests", body?: object) {
    const data = await apiRequest<{ booking: CustomerBooking }>(`${path}/${action}`, {
      method: "POST",
      token: await getAccessToken(),
      body,
    });
    setBooking(data.booking);
  }

  return (
    <div className="mt-6">
      {booking ? (
        <BookingDetails
          booking={booking}
          onCancel={() => act("cancel")}
          onRequestCancellation={(reason) => act("cancellation-requests", { reason })}
        />
      ) : signedOut ? (
        <p className="text-sm" role="status">
          <Link className="underline" href="/login">
            Sign in
          </Link>{" "}
          to view this booking.
        </p>
      ) : error ? (
        <p className="text-sm text-red-700 dark:text-red-400" role="alert">
          {error}
        </p>
      ) : (
        <p className="text-sm text-zinc-600 dark:text-zinc-400" role="status">
          Loading booking...
        </p>
      )}
    </div>
  );
}
