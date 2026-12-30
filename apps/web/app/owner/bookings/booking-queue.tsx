"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";
import { formatBookingTime, formatStatus } from "@/lib/booking";
import {
  bookingFilterQuery,
  bookingFilterStatuses,
  readBookingFilters,
  type BookingFilters,
} from "@/lib/booking-filters";
import { useOwnerData, type OwnerBooking } from "@/lib/owner";
import { buttonClass, cardClass, ErrorText, inputClass } from "../ui";

function resultText(count: number, { status, from, to }: BookingFilters) {
  const kind = status === "all" ? "" : `${formatStatus(status).toLowerCase()} `;
  const dates = from || to ? " for these dates" : "";
  return `${count || "No"} ${kind}${count === 1 ? "booking" : "bookings"}${dates}.`;
}

export function BookingQueue() {
  // The filters live in the URL, so links, refresh, and Back all keep them.
  const filters = readBookingFilters(useSearchParams());
  const query = bookingFilterQuery(filters);
  const { data, error } = useOwnerData<{ bookings: OwnerBooking[] }>(
    `/bookings${bookingFilterQuery(filters, "api")}`,
  );

  return (
    <>
      <FilterForm filters={filters} query={query} />
      <p className="text-sm text-zinc-600 dark:text-zinc-400" role="status">
        {data
          ? resultText(data.bookings.length, filters)
          : error
            ? ""
            : "Loading bookings..."}
      </p>
      <ErrorText>{error}</ErrorText>
      {data?.bookings.length ? (
        <ul className="space-y-3">
          {data.bookings.map((booking) => (
            <li className={cardClass} key={booking.id}>
              <Link
                className="text-base font-medium break-words underline"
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
      ) : null}
    </>
  );
}

function FilterForm({ filters, query }: { filters: BookingFilters; query: string }) {
  const router = useRouter();
  // Edits belong to the URL they started from, so navigating away discards them.
  const [draft, setDraft] = useState({ query, filters });
  const values = draft.query === query ? draft.filters : filters;

  function bind(name: keyof BookingFilters) {
    return {
      className: inputClass,
      value: values[name],
      onChange: (event: { target: { value: string } }) =>
        setDraft({ query, filters: { ...values, [name]: event.target.value } }),
    };
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(`/owner/bookings${bookingFilterQuery(values)}`);
  }

  return (
    <form
      aria-label="Filter bookings"
      className={`${cardClass} space-y-4`}
      onSubmit={onSubmit}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          Status
          <select {...bind("status")}>
            {bookingFilterStatuses.map((value) => (
              <option key={value} value={value}>
                {formatStatus(value)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          From date
          <input {...bind("from")} type="date" min="2000-01-01" max="9999-12-31" />
        </label>
        <label className="block">
          To date
          <input
            {...bind("to")}
            type="date"
            min={values.from || "2000-01-01"}
            max="9999-12-31"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button className={buttonClass} type="submit">
          Show bookings
        </button>
        {filters.from || filters.to ? (
          <Link
            className="underline"
            href={`/owner/bookings${bookingFilterQuery({ ...filters, from: "", to: "" })}`}
          >
            Clear dates
          </Link>
        ) : null}
      </div>
    </form>
  );
}
