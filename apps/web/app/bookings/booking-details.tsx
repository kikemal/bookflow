"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/api";
import {
  formatBookingTime,
  formatMoney,
  formatStatus,
  type CustomerBooking,
} from "@/lib/booking";

export function BookingDetails({
  booking,
  onCancel,
}: {
  booking: CustomerBooking;
  onCancel: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function cancel() {
    setPending(true);
    setError("");
    try {
      await onCancel();
      setConfirming(false);
      setMessage("Booking cancelled.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  const rows: [string, string][] = [
    ["Status", formatStatus(booking.status)],
    ["Business", booking.businessName],
    ["Preferred start", formatBookingTime(booking.preferredStartAt, booking.timezone)],
    ["Estimated end", formatBookingTime(booking.preferredEndAt, booking.timezone)],
    ["Duration", `${booking.durationMinutes} minutes`],
    ["Price", formatMoney(booking.priceMinor, booking.currency)],
    ["Customer", booking.customerName],
    ["Service address", booking.address],
    ["Instructions", booking.instructions ?? "None"],
  ];

  return (
    <section className="rounded-2xl border border-zinc-200 p-4 text-sm dark:border-zinc-800">
      <h2 className="text-base font-medium">{booking.serviceName}</h2>
      <dl className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
        {rows.map(([label, value]) => (
          <div className="contents" key={label}>
            <dt className="text-zinc-500 dark:text-zinc-400">{label}</dt>
            <dd className="mb-1 break-words sm:mb-0">{value}</dd>
          </div>
        ))}
      </dl>
      {booking.canCancel ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {confirming ? (
            <>
              <span>Cancel this booking?</span>
              <button
                className="rounded-lg bg-red-700 px-4 py-2 font-medium text-white disabled:opacity-60"
                type="button"
                disabled={pending}
                onClick={() => void cancel()}
              >
                {pending ? "Cancelling..." : "Yes, cancel booking"}
              </button>
              <button
                className="rounded-lg border border-zinc-300 px-4 py-2 dark:border-zinc-700"
                type="button"
                disabled={pending}
                onClick={() => setConfirming(false)}
              >
                Keep booking
              </button>
            </>
          ) : (
            <button
              className="rounded-lg border border-zinc-300 px-4 py-2 dark:border-zinc-700"
              type="button"
              onClick={() => setConfirming(true)}
            >
              Cancel pending booking
            </button>
          )}
        </div>
      ) : null}
      {message ? (
        <p className="mt-3" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 text-red-700 dark:text-red-400" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
