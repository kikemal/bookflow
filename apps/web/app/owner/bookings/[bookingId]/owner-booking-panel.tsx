"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  bookingOutcomeRows,
  formatBookingTime,
  formatMoney,
  formatStatus,
} from "@/lib/booking";
import {
  useOwnerData,
  type BookingHistoryEntry,
  type OwnerBooking,
  type OwnerBookingDetail,
} from "@/lib/owner";
import { cardClass, ErrorText, Loading, SuccessText } from "../../ui";
import { BookingActions, type BookingActionProps } from "./booking-actions";
import { PaymentForm } from "./payment-form";

function rowsFor(booking: OwnerBooking): [string, string][] {
  const time = (iso: string) => formatBookingTime(iso, booking.timezone);
  return [
    ["Status", formatStatus(booking.status)],
    ...bookingOutcomeRows(booking),
    ...(booking.cleaner
      ? [["Cleaner", booking.cleaner.fullName] as [string, string]]
      : []),
    ["Requested start", time(booking.preferredStartAt)],
    ["Duration", `${booking.durationMinutes} minutes`],
    ["Price", formatMoney(booking.priceMinor, booking.currency)],
    ["Customer", booking.customerName],
    ["Phone", booking.customerPhone],
    ["Email", booking.customerEmail ?? "Not provided"],
    ["Service address", booking.address],
    ["Instructions", booking.instructions ?? "None"],
    ["Received", time(booking.createdAt)],
  ];
}

export function OwnerBookingPanel({ bookingId }: { bookingId: string }) {
  const { data, error, setData } = useOwnerData<OwnerBookingDetail>(
    `/bookings/${encodeURIComponent(bookingId)}`,
  );
  const [message, setMessage] = useState("");

  const onChange: BookingActionProps["onChange"] = (detail, text) => {
    setData(detail);
    setMessage(text);
  };

  // Next.js keeps hidden pages mounted, so clear the message when leaving.
  useEffect(() => () => setMessage(""), []);

  return (
    <>
      <Link className="text-sm underline" href="/owner/bookings">
        Back to bookings
      </Link>
      <SuccessText>{message}</SuccessText>
      {data ? (
        <>
          <section className={cardClass}>
            <h2 className="text-base font-medium">{data.booking.serviceName}</h2>
            <dl className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
              {rowsFor(data.booking).map(([label, value]) => (
                <div className="contents" key={label}>
                  <dt className="text-zinc-500 dark:text-zinc-400">{label}</dt>
                  <dd className="mb-1 break-words sm:mb-0">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <BookingActions booking={data.booking} onChange={onChange} />
          <PaymentForm booking={data.booking} onChange={onChange} />
          <History entries={data.history} timezone={data.booking.timezone} />
        </>
      ) : error ? (
        <ErrorText>{error}</ErrorText>
      ) : (
        <Loading label="Loading booking..." />
      )}
    </>
  );
}

function History({
  entries,
  timezone,
}: {
  entries: BookingHistoryEntry[];
  timezone: string;
}) {
  return (
    <section className={cardClass}>
      <h2 className="text-base font-medium">History</h2>
      <ol className="mt-3 space-y-3">
        {entries.map((entry) => (
          <li key={`${entry.createdAt}-${entry.toStatus}`}>
            {formatStatus(entry.toStatus)} by {entry.changedByRole}
            <span className="block text-zinc-500 dark:text-zinc-400">
              {formatBookingTime(entry.createdAt, timezone)}
            </span>
            {entry.note ? (
              <span className="block break-words">{entry.note}</span>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
