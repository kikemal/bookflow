"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { formatMoney } from "@/lib/booking";
import { ErrorText } from "../../owner/ui";
import { BookingForm } from "./booking-form";

type Business = {
  name: string;
  slug: string;
  description: string | null;
  phone: string;
  timezone: string;
  currency: string;
};

type Service = {
  id: string;
  name: string;
  description: string | null;
  priceMinor: number;
  currency: string;
  durationMinutes: number;
};

export function BusinessProfile({ slug }: { slug: string }) {
  const [status, setStatus] = useState("Loading business...");
  const [error, setError] = useState("");
  const [business, setBusiness] = useState<Business | null>(null);
  const [services, setServices] = useState<Service[]>([]);

  useEffect(() => {
    Promise.all([
      apiGet<{ business: Business }>(`/api/v1/businesses/${slug}`),
      apiGet<{ services: Service[] }>(`/api/v1/businesses/${slug}/services`),
    ])
      .then(([businessData, serviceData]) => {
        setBusiness(businessData.business);
        setServices(serviceData.services);
        setStatus(serviceData.services.length ? "" : "No active services yet.");
      })
      .catch(() => {
        setStatus("");
        setError("This business could not be loaded. Check the link, then try again.");
      });
  }, [slug]);

  return (
    <div>
      <Link
        className="text-sm text-zinc-600 underline dark:text-zinc-400"
        href="/businesses"
      >
        Back to businesses
      </Link>
      {business ? (
        <>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {business.name}
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            {business.description ?? "No description yet."}
          </p>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            {business.phone} · {business.timezone} · {business.currency}
          </p>
        </>
      ) : null}
      {status ? (
        <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400" role="status">
          {status}
        </p>
      ) : null}
      <div className="mt-6 empty:hidden">
        <ErrorText>{error}</ErrorText>
      </div>
      <ul className="mt-6 space-y-3">
        {services.map((service) => (
          <li
            className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950"
            key={service.id}
          >
            <h2 className="font-medium text-zinc-950 dark:text-zinc-50">
              {service.name}
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {service.description ?? "No description yet."}
            </p>
            <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">
              {formatMoney(service.priceMinor, service.currency)} ·{" "}
              {service.durationMinutes} minutes
            </p>
          </li>
        ))}
      </ul>
      {business ? (
        <BookingForm
          businessSlug={slug}
          timezone={business.timezone}
          services={services}
        />
      ) : null}
    </div>
  );
}
