"use client";

import Link from "next/link";
import { formatMoney } from "@/lib/booking";
import { useOwnerData, type OwnerSummary } from "@/lib/owner";
import { cardClass, ErrorText, Loading } from "./ui";

export function OwnerDashboard() {
  const { data, error } = useOwnerData<OwnerSummary>("/summary");

  if (!data) {
    return error ? (
      <ErrorText>{error}</ErrorText>
    ) : (
      <Loading label="Loading your summary..." />
    );
  }

  const { bookings, paid } = data;
  const requests = bookings.cancellationRequests;
  const cards = [
    ["pending", "Pending", bookings.pending, "Waiting for your review"],
    ["confirmed", "Upcoming", bookings.confirmed, "Confirmed, not started yet"],
    ["in_progress", "In progress", bookings.inProgress, "A cleaner is working"],
    ["completed", "Completed", bookings.completed, "Finished jobs"],
  ] as const;

  return (
    <>
      {requests ? (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          {requests === 1
            ? "1 customer asked to cancel a confirmed booking."
            : `${requests} customers asked to cancel confirmed bookings.`}{" "}
          <Link
            className="font-medium underline"
            href="/owner/bookings?status=confirmed"
          >
            Review upcoming bookings
          </Link>
        </p>
      ) : null}
      <section aria-labelledby="bookings-heading" className="space-y-3">
        <h2 className="text-lg font-medium" id="bookings-heading">
          Bookings
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {cards.map(([status, label, count, hint]) => (
            <li key={status}>
              <Link
                className={`${cardClass} block hover:border-zinc-400 dark:hover:border-zinc-600`}
                href={`/owner/bookings?status=${status}`}
              >
                <span className="block font-medium">{label}</span>
                <span className="mt-1 block text-3xl font-semibold tabular-nums">
                  {count}
                </span>
                <span className="mt-1 block text-zinc-600 dark:text-zinc-400">
                  {hint}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="paid-heading" className={cardClass}>
        <h2 className="text-lg font-medium" id="paid-heading">
          Payments received
        </h2>
        {paid.length ? (
          <ul className="mt-2 space-y-2">
            {paid.map((total) => (
              <li key={total.currency}>
                <span className="text-2xl font-semibold break-words tabular-nums">
                  {formatMoney(total.amountMinor, total.currency)}
                </span>{" "}
                from {total.count} {total.count === 1 ? "booking" : "bookings"}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2">
            No payments recorded yet. Open a booking to record one after you are paid.
          </p>
        )}
      </section>
    </>
  );
}
