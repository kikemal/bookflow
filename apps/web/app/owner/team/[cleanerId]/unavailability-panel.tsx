"use client";

import { FormEvent, useState } from "react";
import { errorMessage } from "@/lib/api";
import { formatBookingTime, zonedInputToUtc } from "@/lib/booking";
import {
  ownerRequest,
  useOwnerData,
  type OwnerBusiness,
  type Unavailability,
} from "@/lib/owner";
import {
  buttonClass,
  cardClass,
  ErrorText,
  inputClass,
  Loading,
  secondaryButtonClass,
} from "../../ui";

export function UnavailabilityPanel({
  path,
  canAdd,
}: {
  path: string;
  canAdd: boolean;
}) {
  const periods = useOwnerData<{ unavailability: Unavailability[] }>(path);
  const business = useOwnerData<{ business: OwnerBusiness }>("/business");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const loadError = periods.error || business.error;
  if (!periods.data || !business.data) {
    return loadError ? (
      <ErrorText>{loadError}</ErrorText>
    ) : (
      <Loading label="Loading unavailable periods..." />
    );
  }

  const { timezone } = business.data.business;
  const items = periods.data.unavailability;

  async function run(work: () => Promise<void>) {
    setPending(true);
    setError("");
    try {
      await work();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const start = zonedInputToUtc(startsAt, timezone);
      const end = zonedInputToUtc(endsAt, timezone);
      if (end <= start) {
        throw new Error("The end must be after the start.");
      }
      if (Date.parse(end) <= Date.now()) {
        throw new Error("Choose a period that has not already ended.");
      }
      const data = await ownerRequest<{ unavailability: Unavailability }>(path, {
        method: "POST",
        body: { startsAt: start, endsAt: end, reason: reason.trim() || undefined },
      });
      periods.setData({
        unavailability: [...items, data.unavailability].sort((a, b) =>
          a.startsAt.localeCompare(b.startsAt),
        ),
      });
      setStartsAt("");
      setEndsAt("");
      setReason("");
    });
  }

  function onRemove(id: string) {
    void run(async () => {
      await ownerRequest(`${path}/${id}`, { method: "DELETE" });
      periods.setData({ unavailability: items.filter((item) => item.id !== id) });
    });
  }

  return (
    <section className={`${cardClass} space-y-4`}>
      <h2 className="text-base font-medium">Unavailable periods</h2>
      {items.length ? (
        <ul className="space-y-2">
          {items.map((item) => {
            const label = `${formatBookingTime(item.startsAt, timezone)} to ${formatBookingTime(item.endsAt, timezone)}`;
            return (
              <li
                className="flex flex-wrap items-center justify-between gap-2"
                key={item.id}
              >
                <span>
                  {label}
                  {item.reason ? (
                    <span className="block text-zinc-600 dark:text-zinc-400">
                      {item.reason}
                    </span>
                  ) : null}
                </span>
                <button
                  className={secondaryButtonClass}
                  type="button"
                  disabled={pending}
                  aria-label={`Remove ${label}`}
                  onClick={() => onRemove(item.id)}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>No current or upcoming unavailable periods.</p>
      )}
      {canAdd ? (
        <form className="space-y-3" onSubmit={onSubmit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              From ({timezone})
              <input
                className={inputClass}
                type="datetime-local"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
                required
              />
            </label>
            <label className="block">
              Until ({timezone})
              <input
                className={inputClass}
                type="datetime-local"
                value={endsAt}
                onChange={(event) => setEndsAt(event.target.value)}
                required
              />
            </label>
          </div>
          <label className="block">
            Reason (optional)
            <input
              className={inputClass}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
            />
          </label>
          <button className={buttonClass} type="submit" disabled={pending}>
            {pending ? "Saving..." : "Add unavailable period"}
          </button>
        </form>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
