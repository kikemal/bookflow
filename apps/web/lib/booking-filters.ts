export const bookingFilterStatuses = [
  "pending",
  "confirmed",
  "in_progress",
  "completed",
  "rejected",
  "cancelled",
  "all",
];

/** Dates are `YYYY-MM-DD` in the business timezone, or empty. */
export type BookingFilters = { status: string; from: string; to: string };

/** Pending bookings need a decision, so they are the default. */
export function readBookingFilters(params: { get(name: string): string | null }) {
  const status = params.get("status") ?? "";
  return {
    status: bookingFilterStatuses.includes(status) ? status : "pending",
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
  };
}

/** The API has no "all" status. It returns every status when none is given. */
export function bookingFilterQuery(filters: BookingFilters, target?: "api") {
  const params = new URLSearchParams();
  if (target !== "api" || filters.status !== "all") {
    params.set("status", filters.status);
  }
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  const query = params.toString();
  return query && `?${query}`;
}
