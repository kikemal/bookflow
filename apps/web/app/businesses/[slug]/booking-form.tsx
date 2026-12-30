"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { apiRequest, errorMessage } from "@/lib/api";
import {
  formatBookingTime,
  formatMoney,
  guestBookingHref,
  zonedInputToUtc,
  type CustomerBooking,
} from "@/lib/booking";
import { getAccessToken } from "@/lib/supabase/client";
import { focusOnMount } from "../../owner/ui";

type Service = {
  id: string;
  name: string;
  priceMinor: number;
  currency: string;
};

type Created = { booking: CustomerBooking; guestAccessToken?: string };

const inputClass =
  "mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";
const cardClass =
  "mt-8 space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950";
const buttonClass =
  "rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-50 dark:text-zinc-950";

const emptyFields = {
  preferredStartAt: "",
  fullName: "",
  phone: "",
  email: "",
  serviceAddress: "",
  instructions: "",
};

export function BookingForm({
  businessSlug,
  timezone,
  services,
}: {
  businessSlug: string;
  timezone: string;
  services: Service[];
}) {
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [fields, setFields] = useState(emptyFields);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  const [pending, setPending] = useState(false);

  function bind(name: keyof typeof emptyFields) {
    return {
      className: inputClass,
      value: fields[name],
      onChange: (event: { target: { value: string } }) =>
        setFields((current) => ({ ...current, [name]: event.target.value })),
    };
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const result = await apiRequest<Created>("/api/v1/bookings", {
        method: "POST",
        token: await getAccessToken(),
        body: {
          businessSlug,
          serviceId,
          preferredStartAt: zonedInputToUtc(fields.preferredStartAt, timezone),
          customer: {
            fullName: fields.fullName,
            phone: fields.phone,
            email: fields.email.trim() || undefined,
          },
          serviceAddress: fields.serviceAddress,
          instructions: fields.instructions.trim() || undefined,
        },
      });
      setCreated(result);
      setFields(emptyFields);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  if (!services.length) {
    return null;
  }

  if (created) {
    const { booking, guestAccessToken } = created;
    return (
      <section className={`${cardClass} text-sm`}>
        <h2
          className="text-lg font-medium text-zinc-950 dark:text-zinc-50"
          ref={focusOnMount}
          tabIndex={-1}
        >
          Booking requested
        </h2>
        <p role="status">
          {booking.serviceName} on{" "}
          {formatBookingTime(booking.preferredStartAt, booking.timezone)} is pending
          owner review.
        </p>
        {guestAccessToken ? (
          <div>
            <p>
              Save this guest access token. It is shown once and works until 30 days
              after your appointment.
            </p>
            <code className="mt-2 block rounded-lg bg-zinc-100 p-3 break-all select-all dark:bg-zinc-900">
              {guestAccessToken}
            </code>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-4">
          <a
            className={buttonClass}
            href={
              guestAccessToken
                ? guestBookingHref(guestAccessToken)
                : `/bookings/${booking.id}`
            }
          >
            View booking
          </a>
          <button className="underline" type="button" onClick={() => setCreated(null)}>
            Make another booking
          </button>
        </div>
      </section>
    );
  }

  return (
    <form className={cardClass} onSubmit={onSubmit}>
      <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
        Request a booking
      </h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        The owner reviews your preferred time before confirming. You can book as a
        guest, or{" "}
        <Link className="underline" href="/login">
          sign in
        </Link>{" "}
        first to keep bookings in your account.
      </p>
      <label className="block text-sm">
        Service
        <select
          className={inputClass}
          value={serviceId}
          onChange={(event) => setServiceId(event.target.value)}
        >
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.name} ({formatMoney(service.priceMinor, service.currency)})
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Preferred start ({timezone})
        <input type="datetime-local" {...bind("preferredStartAt")} required />
        <span className="mt-1 block text-xs text-zinc-600 dark:text-zinc-400">
          Between 2 hours and 60 days from now.
        </span>
      </label>
      <label className="block text-sm">
        Full name
        <input
          {...bind("fullName")}
          autoComplete="name"
          minLength={2}
          maxLength={120}
          required
        />
      </label>
      <label className="block text-sm">
        Phone
        <input
          {...bind("phone")}
          type="tel"
          autoComplete="tel"
          minLength={7}
          maxLength={32}
          required
        />
      </label>
      <label className="block text-sm">
        Email (optional)
        <input {...bind("email")} type="email" autoComplete="email" maxLength={254} />
      </label>
      <label className="block text-sm">
        Service address
        <input
          {...bind("serviceAddress")}
          autoComplete="street-address"
          minLength={5}
          maxLength={300}
          required
        />
      </label>
      <label className="block text-sm">
        Instructions (optional)
        <textarea {...bind("instructions")} maxLength={2000} />
      </label>
      {error ? (
        <p className="text-sm text-red-700 dark:text-red-400" role="alert">
          {error}
        </p>
      ) : null}
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? "Submitting..." : "Submit booking"}
      </button>
    </form>
  );
}
