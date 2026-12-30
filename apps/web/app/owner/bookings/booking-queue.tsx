"use client";

import Link from "next/link";
import { useState } from "react";
import { formatBookingTime, formatMoney, formatStatus } from "@/lib/booking";
import { useOwnerData, type OwnerBooking, type OwnerSummary } from "@/lib/owner";
import { cardClass, ErrorText, inputClass, Loading } from "../ui";

const statuses = [
  "pending",
  "confirmed",
  "in_progress",
  "completed",
  "rejected",
  "cancelled",
];

function PaidTotal() {
  const { data, error } = useOwnerData<OwnerSummary>("/summary");
  if (!data) {
    return error ? <ErrorText>{error}</ErrorText> : null;
  }
  const totals = data.paid.map(
    (total) => `${formatMoney(total.amountMinor, total.currency)} (${total.count})`,
  );
  return (
    <p className="text-sm">
      Payments recorded: {totals.length ? totals.join(", ") : "none yet"}
    </p>
  );
}

export function BookingQueue() {
  const [status, setStatus] = useState("pending");
  const { data, error } = useOwnerData<{ bookings: OwnerBooking[] }>(
    status ? `/bookings?status=${status}` : "/bookings",
  );

  return (
    <>
      <PaidTotal />
      <label className="block max-w-xs text-sm">
        Status
        <select
          className={inputClass}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          {statuses.map((value) => (
            <option key={value} value={value}>
              {formatStatus(value)}
            </option>
          ))}
          <option value="">All</option>
        </select>
      </label>
      {!data ? (
        error ? (
          <ErrorText>{error}</ErrorText>
        ) : (
          <Loading label="Loading bookings..." />
        )
      ) : data.bookings.length ? (
        <ul className="space-y-3">
          {data.bookings.map((booking) => (
            <li className={cardClass} key={booking.id}>
              <Link
                className="text-base font-medium underline"
                href={`/owner/bookings/${booking.id}`}
              >
                {booking.serviceName} for {booking.customerName}
              </Link>
              <p className="mt-1">
                {formatBookingTime(
                  booking.scheduledStartAt ?? booking.preferredStartAt,
                  booking.timezone,
                )}
                {booking.cleaner ? ` · ${booking.cleaner.fullName}` : ""}
              </p>
              {booking.cancellationRequest?.status === "pending" ? (
                <p className="mt-1 font-medium text-amber-800 dark:text-amber-300">
                  The customer asked to cancel
                </p>
              ) : null}
              <p className="mt-1 break-words text-zinc-600 dark:text-zinc-400">
                {formatStatus(booking.status)}
                {booking.payment?.status === "paid" ? " · Paid" : ""} ·{" "}
                {booking.address}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm" role="status">
          {status
            ? `No ${formatStatus(status).toLowerCase()} bookings.`
            : "No bookings yet."}
        </p>
      )}
    </>
  );
}
