"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { errorMessage } from "@/lib/api";
import { currencyDigits, formatMoney, toMinorUnits } from "@/lib/booking";
import { ownerRequest, useOwnerData, type OwnerBusiness } from "@/lib/owner";
import {
  buttonClass,
  cardClass,
  ErrorText,
  focusOnMount,
  inputClass,
  Loading,
  secondaryButtonClass,
  SuccessText,
} from "../ui";

type Service = {
  id: string;
  name: string;
  priceMinor: number;
  currency: string;
  durationMinutes: number;
  isActive: boolean;
};

export function ServiceManager() {
  const business = useOwnerData<{ business: OwnerBusiness }>("/business");
  const services = useOwnerData<{ services: Service[] }>("/services");
  const error = business.error || services.error;

  if (error) {
    return <ErrorText>{error}</ErrorText>;
  }
  if (!business.data || !services.data) {
    return <Loading label="Loading services..." />;
  }

  const { slug, currency } = business.data.business;
  const list = services.data.services;

  return (
    <>
      <p className="text-sm">
        Customers see your active services on{" "}
        <Link className="break-words underline" href={`/businesses/${slug}`}>
          your public page
        </Link>
        .
      </p>
      {list.length ? (
        <ul className="space-y-3">
          {list.map((service) => (
            <li key={service.id}>
              <ServiceCard
                service={service}
                onChange={(updated) =>
                  services.setData({
                    services: list.map((item) =>
                      item.id === updated.id ? updated : item,
                    ),
                  })
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">No services yet. Add your first one below.</p>
      )}
      <ServiceForm
        currency={currency}
        onCreated={(service) => services.setData({ services: [...list, service] })}
      />
    </>
  );
}

function ServiceCard({
  service,
  onChange,
}: {
  service: Service;
  onChange: (service: Service) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function deactivate() {
    setPending(true);
    setError("");
    try {
      const data = await ownerRequest<{ service: Service }>(
        `/services/${service.id}/deactivate`,
        { method: "POST" },
      );
      setConfirming(false);
      onChange(data.service);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <article className={`${cardClass} space-y-3`}>
      <div>
        <h2 className="text-base font-medium break-words">{service.name}</h2>
        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
          {formatMoney(service.priceMinor, service.currency)} ·{" "}
          {service.durationMinutes} minutes · {service.isActive ? "Active" : "Inactive"}
        </p>
      </div>
      {!service.isActive ? null : confirming ? (
        <>
          <p ref={focusOnMount} tabIndex={-1}>
            Deactivate {service.name}? Customers can no longer book it, and it
            can&apos;t be turned back on here. Existing bookings stay.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              className="rounded-lg bg-red-700 px-4 py-2 font-medium text-white disabled:opacity-60"
              type="button"
              disabled={pending}
              onClick={() => void deactivate()}
            >
              {pending ? "Deactivating..." : "Yes, deactivate"}
            </button>
            <button
              className={secondaryButtonClass}
              type="button"
              disabled={pending}
              onClick={() => setConfirming(false)}
            >
              Keep active
            </button>
          </div>
        </>
      ) : (
        <button
          aria-label={`Deactivate ${service.name}`}
          className={secondaryButtonClass}
          type="button"
          onClick={() => setConfirming(true)}
        >
          Deactivate
        </button>
      )}
      <ErrorText>{error}</ErrorText>
    </article>
  );
}

function ServiceForm({
  currency,
  onCreated,
}: {
  currency: string;
  onCreated: (service: Service) => void;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [duration, setDuration] = useState("120");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Next.js keeps hidden pages mounted, so clear the message when leaving.
  useEffect(() => () => setMessage(""), []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");
    try {
      const data = await ownerRequest<{ service: Service }>("/services", {
        method: "POST",
        body: {
          name,
          priceMinor: toMinorUnits(price, currency),
          durationMinutes: Number(duration),
        },
      });
      onCreated(data.service);
      setName("");
      setPrice("");
      setMessage(`${data.service.name} was added.`);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className={`${cardClass} space-y-4`} onSubmit={onSubmit}>
      <h2 className="text-base font-medium">Add a service</h2>
      <label className="block">
        Name
        <input
          className={inputClass}
          value={name}
          onChange={(event) => setName(event.target.value)}
          minLength={2}
          maxLength={120}
          required
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          Price ({currency})
          <input
            className={inputClass}
            type="number"
            inputMode="decimal"
            min="0"
            step={10 ** -currencyDigits(currency)}
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            required
          />
        </label>
        <label className="block">
          Duration (minutes)
          <input
            className={inputClass}
            type="number"
            inputMode="numeric"
            min="1"
            value={duration}
            onChange={(event) => setDuration(event.target.value)}
            required
          />
        </label>
      </div>
      <SuccessText>{message}</SuccessText>
      <ErrorText>{error}</ErrorText>
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? "Adding..." : "Add service"}
      </button>
    </form>
  );
}
