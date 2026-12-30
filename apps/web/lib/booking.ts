export type CustomerBooking = {
  id: string;
  status: string;
  canCancel: boolean;
  canRequestCancellation: boolean;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  cancellationRequest: {
    status: "pending" | "approved" | "rejected";
    reason: string | null;
    decisionReason: string | null;
    requestedAt: string;
    decidedAt: string | null;
  } | null;
  businessName: string;
  timezone: string;
  serviceName: string;
  preferredStartAt: string;
  preferredEndAt: string;
  priceMinor: number;
  currency: string;
  durationMinutes: number;
  address: string;
  instructions: string | null;
  customerName: string;
  createdAt: string;
};

function safeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return "UTC";
  }
}

/** Offset in ms between wall-clock time in `timeZone` and UTC at `instant`. */
function zoneOffset(instant: number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(instant)
      .map((part) => [part.type, part.value]),
  );
  const wall = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return wall - Math.floor(instant / 1000) * 1000;
}

/** Converts a `datetime-local` value read in `timeZone` to a UTC ISO string. */
export function zonedInputToUtc(value: string, timeZone: string) {
  const zone = safeZone(timeZone);
  const wall = Date.parse(`${value}Z`);
  if (Number.isNaN(wall)) {
    throw new Error("Choose a valid date and time.");
  }
  const firstGuess = wall - zoneOffset(wall, zone);
  return new Date(wall - zoneOffset(firstGuess, zone)).toISOString();
}

/** The `datetime-local` value for a UTC time, as read in `timeZone`. */
export function utcToZonedInput(iso: string, timeZone: string) {
  const instant = Date.parse(iso);
  const wall = instant + zoneOffset(instant, safeZone(timeZone));
  return new Date(wall).toISOString().slice(0, 16);
}

export function formatBookingTime(iso: string, timeZone: string) {
  const zone = safeZone(timeZone);
  const text = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
  return `${text} (${zone})`;
}

function moneyFormat(currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency });
}

/** Decimal places the currency uses, such as 2 for USD and 0 for JPY. */
export function currencyDigits(currency: string) {
  return moneyFormat(currency).resolvedOptions().maximumFractionDigits ?? 2;
}

export function formatMoney(minor: number, currency: string) {
  return moneyFormat(currency).format(minor / 10 ** currencyDigits(currency));
}

/** Converts a typed amount such as "1200.50" to minor units. */
export function toMinorUnits(value: string, currency: string) {
  const digits = currencyDigits(currency);
  const [, decimals = ""] = value.trim().split(".");
  if (!/^\d+(\.\d+)?$/.test(value.trim()) || decimals.length > digits) {
    throw new Error("Enter a valid price.");
  }
  return Math.round(Number(value) * 10 ** digits);
}

export function formatStatus(status: string) {
  const text = status.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Rows that exist only after someone acted on the booking. */
export function bookingOutcomeRows(
  booking: Pick<
    CustomerBooking,
    | "timezone"
    | "scheduledStartAt"
    | "scheduledEndAt"
    | "rejectionReason"
    | "cancellationReason"
    | "cancellationRequest"
  >,
) {
  const rows: [string, string][] = [];
  const time = (iso: string) => formatBookingTime(iso, booking.timezone);
  if (booking.scheduledStartAt && booking.scheduledEndAt) {
    rows.push(["Scheduled start", time(booking.scheduledStartAt)]);
    rows.push(["Scheduled end", time(booking.scheduledEndAt)]);
  }
  if (booking.rejectionReason) {
    rows.push(["Rejection reason", booking.rejectionReason]);
  }
  if (booking.cancellationReason) {
    rows.push(["Cancellation reason", booking.cancellationReason]);
  }
  const request = booking.cancellationRequest;
  if (request?.status === "pending") {
    rows.push(["Cancellation request", "Waiting for the business to decide"]);
  } else if (request?.status === "rejected") {
    const why = request.decisionReason ? `: ${request.decisionReason}` : "";
    rows.push(["Cancellation request", `Declined${why}`]);
  }
  return rows;
}

export function guestBookingHref(token: string) {
  // The fragment is never sent to the server, so the token stays out of logs.
  return `/bookings/guest#token=${encodeURIComponent(token)}`;
}

export function tokenFromHash(hash: string) {
  return new URLSearchParams(hash.replace(/^#/, "")).get("token") ?? "";
}
