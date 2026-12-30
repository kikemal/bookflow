"use client";

import Link from "next/link";
import { formatBookingTime, formatMoney, formatStatus } from "@/lib/booking";
import { useOwnerData, type OwnerBooking } from "@/lib/owner";
import { cardClass, ErrorText, Loading } from "../../ui";

function rowsFor(booking: OwnerBooking): [string, string][] {
  const time = (iso: string) => formatBookingTime(iso, booking.timezone);
  return [
    ["Status", formatStatus(booking.status)],
    ["Requested start", time(booking.preferredStartAt)],
    ["Estimated end", time(booking.preferredEndAt)],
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
  const { data, error } = useOwnerData<{ booking: OwnerBooking }>(
    `/bookings/${encodeURIComponent(bookingId)}`,
  );

  return (
    <>
      <Link className="text-sm underline" href="/owner/bookings">
        Back to bookings
      </Link>
      {data ? (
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
      ) : error ? (
        <ErrorText>{error}</ErrorText>
      ) : (
        <Loading label="Loading booking..." />
      )}
    </>
  );
}
