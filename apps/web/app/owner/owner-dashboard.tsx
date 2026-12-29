"use client";

import { FormEvent, useEffect, useState } from "react";
import { getApiUrl } from "@/lib/api";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type Business = {
  name: string;
  slug: string;
  phone: string;
  description: string | null;
};

type Service = {
  id: string;
  name: string;
  priceMinor: number;
  currency: string;
  durationMinutes: number;
  isActive: boolean;
};

export function OwnerDashboard() {
  const [status, setStatus] = useState("Loading owner workspace...");
  const [token, setToken] = useState<string | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [name, setName] = useState("");
  const [priceMinor, setPriceMinor] = useState("120000");
  const [durationMinutes, setDurationMinutes] = useState("120");

  async function authorizedFetch(path: string, init?: RequestInit) {
    if (!token) {
      throw new Error("Not signed in");
    }
    const response = await fetch(`${getApiUrl()}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(init?.headers ?? {}),
      },
    });
    if (!response.ok) {
      throw new Error("Request failed");
    }
    return response.json();
  }

  useEffect(() => {
    async function load() {
      const supabase = createBrowserSupabaseClient();
      if (!supabase) {
        setStatus("Supabase Auth is not configured yet.");
        return;
      }

      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        setStatus("Sign in as an owner to manage services.");
        return;
      }

      setToken(accessToken);
    }

    void load();
  }, []);

  useEffect(() => {
    if (!token) {
      return;
    }

    Promise.all([
      authorizedFetch("/api/v1/owner/business"),
      authorizedFetch("/api/v1/owner/services"),
    ])
      .then(([businessData, serviceData]) => {
        setBusiness(businessData.business as Business);
        setServices(serviceData.services as Service[]);
        setStatus("");
      })
      .catch(() => {
        setStatus("Owner data could not be loaded.");
      });
    // authorizedFetch closes over token; reload when the session token is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const data = await authorizedFetch("/api/v1/owner/services", {
        method: "POST",
        body: JSON.stringify({
          name,
          priceMinor: Number(priceMinor),
          durationMinutes: Number(durationMinutes),
        }),
      });
      setServices((current) => [...current, data.service as Service]);
      setName("");
      setStatus("Service created.");
    } catch {
      setStatus("The service could not be created.");
    }
  }

  async function onDeactivate(serviceId: string) {
    try {
      const data = await authorizedFetch(
        `/api/v1/owner/services/${serviceId}/deactivate`,
        { method: "POST" },
      );
      setServices((current) =>
        current.map((service) =>
          service.id === serviceId ? (data.service as Service) : service,
        ),
      );
    } catch {
      setStatus("The service could not be deactivated.");
    }
  }

  return (
    <div className="mt-6 space-y-6">
      {status ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400" role="status">
          {status}
        </p>
      ) : null}
      {business ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="font-medium text-zinc-950 dark:text-zinc-50">
            {business.name}
          </h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {business.slug} · {business.phone}
          </p>
        </section>
      ) : null}
      {token ? (
        <form
          className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950"
          onSubmit={onCreate}
        >
          <h2 className="font-medium text-zinc-950 dark:text-zinc-50">Add service</h2>
          <label className="block text-sm">
            Name
            <input
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
          <label className="block text-sm">
            Price in minor units
            <input
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
              type="number"
              min="0"
              value={priceMinor}
              onChange={(event) => setPriceMinor(event.target.value)}
              required
            />
          </label>
          <label className="block text-sm">
            Duration in minutes
            <input
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
              type="number"
              min="1"
              value={durationMinutes}
              onChange={(event) => setDurationMinutes(event.target.value)}
              required
            />
          </label>
          <button
            className="rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-950"
            type="submit"
          >
            Create service
          </button>
        </form>
      ) : null}
      <ul className="space-y-3">
        {services.map((service) => (
          <li
            className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950"
            key={service.id}
          >
            <div>
              <p className="font-medium text-zinc-950 dark:text-zinc-50">
                {service.name}
              </p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {service.priceMinor} {service.currency} · {service.durationMinutes} min
                · {service.isActive ? "Active" : "Inactive"}
              </p>
            </div>
            {service.isActive ? (
              <button
                className="text-sm underline"
                type="button"
                onClick={() => void onDeactivate(service.id)}
              >
                Deactivate
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
