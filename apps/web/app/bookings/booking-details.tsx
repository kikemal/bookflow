"use client";

import { FormEvent, useState } from "react";
import { errorMessage } from "@/lib/api";
import {
  bookingOutcomeRows,
  formatBookingTime,
  formatMoney,
  formatStatus,
  type CustomerBooking,
} from "@/lib/booking";
import {
  ErrorText,
  focusOnMount,
  inputClass,
  secondaryButtonClass,
  SuccessText,
} from "../owner/ui";

export function BookingDetails({
  booking,
  onCancel,
  onRequestCancellation,
}: {
  booking: CustomerBooking;
  onCancel: () => Promise<void>;
  onRequestCancellation: (reason: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // A pending booking is cancelled at once. A confirmed one needs the owner to agree.
  const direct = booking.canCancel;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    try {
      if (direct) {
        await onCancel();
        setMessage("Booking cancelled.");
      } else {
        await onRequestCancellation(reason);
        setMessage("Request sent. The booking stays confirmed until the owner agrees.");
      }
      setOpen(false);
      setReason("");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  const rows: [string, string][] = [
    ["Status", formatStatus(booking.status)],
    ...bookingOutcomeRows(booking),
    ["Business", booking.businessName],
    ["Preferred start", formatBookingTime(booking.preferredStartAt, booking.timezone)],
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
            <dt className="text-zinc-600 dark:text-zinc-400">{label}</dt>
            <dd className="mb-1 break-words sm:mb-0">{value}</dd>
          </div>
        ))}
      </dl>
      {direct || booking.canRequestCancellation ? (
        <div className="mt-4">
          {open ? (
            <form className="space-y-3" onSubmit={onSubmit}>
              <p ref={focusOnMount} tabIndex={-1}>
                {direct
                  ? "Cancel this booking?"
                  : "This booking is confirmed, so the business must agree to cancel it."}
              </p>
              {direct ? null : (
                <label className="block">
                  Reason (optional)
                  <textarea
                    className={inputClass}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={500}
                  />
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  className="rounded-lg bg-red-700 px-4 py-2 font-medium text-white disabled:opacity-60"
                  type="submit"
                  disabled={pending}
                >
                  {pending
                    ? "Sending..."
                    : direct
                      ? "Yes, cancel booking"
                      : "Send request"}
                </button>
                <button
                  className={secondaryButtonClass}
                  type="button"
                  disabled={pending}
                  onClick={() => setOpen(false)}
                >
                  Keep booking
                </button>
              </div>
            </form>
          ) : (
            <button
              className={secondaryButtonClass}
              type="button"
              onClick={() => setOpen(true)}
            >
              {direct ? "Cancel pending booking" : "Request cancellation"}
            </button>
          )}
        </div>
      ) : null}
      <div className="mt-3 empty:hidden">
        <SuccessText>{message}</SuccessText>
        <ErrorText>{error}</ErrorText>
      </div>
    </section>
  );
}
