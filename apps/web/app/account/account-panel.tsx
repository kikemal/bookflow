"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiRequest, errorMessage, getApiUrl } from "@/lib/api";
import { formatBookingTime, formatStatus, type CustomerBooking } from "@/lib/booking";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type MeResponse = {
  user: { id: string; email: string | null };
  membership: {
    role: string;
    businessId: string | null;
    cleanerId: string | null;
    customerId: string | null;
  };
};

export function AccountPanel() {
  const [status, setStatus] = useState("Loading account...");
  const [me, setMe] = useState<MeResponse | null>(null);
  const [bookings, setBookings] = useState<CustomerBooking[] | null>(null);
  const [bookingsError, setBookingsError] = useState("");

  useEffect(() => {
    async function load() {
      const supabase = createBrowserSupabaseClient();
      if (!supabase) {
        setStatus("Supabase Auth is not configured yet.");
        return;
      }

      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setStatus("You are not signed in.");
        return;
      }

      const response = await fetch(`${getApiUrl()}/api/v1/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        setStatus("The API could not resolve this account.");
        return;
      }

      setMe((await response.json()) as MeResponse);
      setStatus("Signed in.");

      try {
        const result = await apiRequest<{ bookings: CustomerBooking[] }>(
          "/api/v1/customer/bookings",
          { token },
        );
        setBookings(result.bookings);
      } catch (caught) {
        setBookingsError(`Your bookings could not be loaded. ${errorMessage(caught)}`);
      }
    }

    load().catch(() => setStatus("The API could not resolve this account."));
  }, []);

  return (
    <div className="mt-4 space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
      <p role="status">{status}</p>
      {me ? (
        <dl className="space-y-2">
          <div>
            <dt className="font-medium text-zinc-950 dark:text-zinc-50">Email</dt>
            <dd>{me.user.email ?? "No email on this account"}</dd>
          </div>
          <div>
            <dt className="font-medium text-zinc-950 dark:text-zinc-50">Role</dt>
            <dd>{me.membership.role}</dd>
          </div>
          <div>
            <dt className="font-medium text-zinc-950 dark:text-zinc-50">Business</dt>
            <dd>{me.membership.businessId ?? "None"}</dd>
          </div>
        </dl>
      ) : null}
      {me ? (
        <div>
          <h2 className="font-medium text-zinc-950 dark:text-zinc-50">Your bookings</h2>
          {bookingsError ? (
            <p className="mt-2 text-red-700 dark:text-red-400" role="alert">
              {bookingsError}
            </p>
          ) : !bookings ? (
            <p className="mt-2" role="status">
              Loading bookings...
            </p>
          ) : bookings.length ? (
            <ul className="mt-2 space-y-2">
              {bookings.map((booking) => (
                <li key={booking.id}>
                  <Link
                    className="block rounded-lg border border-zinc-200 p-3 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                    href={`/bookings/${booking.id}`}
                  >
                    <span className="font-medium underline">{booking.serviceName}</span>{" "}
                    · {formatStatus(booking.status)}
                    <span className="mt-1 block">
                      {booking.businessName} ·{" "}
                      {formatBookingTime(booking.preferredStartAt, booking.timezone)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2">
              No bookings yet.{" "}
              <Link className="underline" href="/businesses">
                Browse businesses
              </Link>
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
