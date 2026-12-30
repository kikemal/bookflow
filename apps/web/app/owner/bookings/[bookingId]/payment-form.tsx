"use client";

import { FormEvent, useState } from "react";
import {
  formatBookingTime,
  formatMoney,
  utcToZonedInput,
  zonedInputToUtc,
} from "@/lib/booking";
import {
  buttonClass,
  cardClass,
  ErrorText,
  inputClass,
  secondaryButtonClass,
} from "../../ui";
import { useBookingAction, type BookingActionProps } from "./booking-actions";

const methods = [
  ["cash", "Cash"],
  ["bank_transfer", "Bank transfer"],
  ["other", "Other"],
] as const;

export function PaymentForm(props: BookingActionProps) {
  const { booking } = props;
  const { payment } = booking;
  const [method, setMethod] = useState("cash");
  const [paidAt, setPaidAt] = useState(() =>
    utcToZonedInput(new Date().toISOString(), booking.timezone),
  );
  const { pending, error, run } = useBookingAction(props);
  const price = formatMoney(booking.priceMinor, booking.currency);

  if (payment?.status === "paid") {
    const label = methods.find(([value]) => value === payment.method)?.[1];
    return (
      <section className={`${cardClass} space-y-3`}>
        <h2 className="text-base font-medium">Payment</h2>
        <p>
          Paid {formatMoney(payment.amountMinor, payment.currency)}
          {label ? ` · ${label}` : ""}
          {payment.paidAt
            ? ` · ${formatBookingTime(payment.paidAt, booking.timezone)}`
            : ""}
        </p>
        <ErrorText>{error}</ErrorText>
        <button
          className={secondaryButtonClass}
          type="button"
          disabled={pending}
          onClick={() =>
            void run("payment", () => ({ status: "unpaid" }), "Marked as unpaid.")
          }
        >
          {pending ? "Saving..." : "Mark as unpaid"}
        </button>
      </section>
    );
  }

  if (!["confirmed", "in_progress", "completed"].includes(booking.status)) {
    return null;
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(
      "payment",
      () => ({
        status: "paid",
        amountMinor: booking.priceMinor,
        method,
        paidAt: zonedInputToUtc(paidAt, booking.timezone),
      }),
      "Payment recorded.",
    );
  }

  return (
    <form className={`${cardClass} space-y-4`} onSubmit={onSubmit}>
      <h2 className="text-base font-medium">Payment</h2>
      <p>Not paid yet. Record the full {price} once you have received it.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          Method
          <select
            className={inputClass}
            value={method}
            onChange={(event) => setMethod(event.target.value)}
          >
            {methods.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          Paid at ({booking.timezone})
          <input
            className={inputClass}
            type="datetime-local"
            value={paidAt}
            onChange={(event) => setPaidAt(event.target.value)}
            required
          />
        </label>
      </div>
      <ErrorText>{error}</ErrorText>
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? "Saving..." : `Record ${price} as paid`}
      </button>
    </form>
  );
}
