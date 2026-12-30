"use client";

import { FormEvent, useState } from "react";
import { errorMessage } from "@/lib/api";
import { ownerRequest, useOwnerData, weekdayNames, type DayHours } from "@/lib/owner";
import { buttonClass, cardClass, ErrorText, Loading, SuccessText } from "./ui";

const timeClass =
  "rounded-lg border border-zinc-300 bg-white px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900";

export function WeeklyHoursForm({
  path,
  title,
  openLabel,
  readOnly = false,
}: {
  path: string;
  title: string;
  openLabel: string;
  readOnly?: boolean;
}) {
  const { data, error: loadError, setData } = useOwnerData<{ hours: DayHours[] }>(path);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!data) {
    return loadError ? (
      <ErrorText>{loadError}</ErrorText>
    ) : (
      <Loading label="Loading hours..." />
    );
  }

  const { hours } = data;

  function change(weekday: number, patch: Partial<DayHours>) {
    setMessage("");
    setData({
      hours: hours.map((day) => (day.weekday === weekday ? { ...day, ...patch } : day)),
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const invalid = hours.find(
      (day) => day.isOpen && (!day.start || !day.end || day.start >= day.end),
    );
    if (invalid) {
      setError(`${weekdayNames[invalid.weekday]}: the start must be before the end.`);
      return;
    }
    setPending(true);
    setError("");
    try {
      setData(
        await ownerRequest<{ hours: DayHours[] }>(path, {
          method: "PUT",
          body: { hours },
        }),
      );
      setMessage("Hours saved.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className={`${cardClass} space-y-3`} onSubmit={onSubmit}>
      <h2 className="text-base font-medium">{title}</h2>
      <fieldset className="space-y-2" disabled={pending || readOnly}>
        <legend className="sr-only">{title}</legend>
        {hours.map((day) => {
          const name = weekdayNames[day.weekday];
          return (
            <div
              className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1"
              key={day.weekday}
            >
              <label className="flex w-32 items-center gap-2">
                <input
                  type="checkbox"
                  checked={day.isOpen}
                  aria-label={`${name}: ${openLabel}`}
                  onChange={(event) =>
                    change(
                      day.weekday,
                      event.target.checked
                        ? { isOpen: true, start: "08:00", end: "17:00" }
                        : { isOpen: false, start: null, end: null },
                    )
                  }
                />
                {name}
              </label>
              {day.isOpen ? (
                <span className="flex items-center gap-2">
                  <input
                    className={timeClass}
                    type="time"
                    aria-label={`${name} start`}
                    value={day.start ?? ""}
                    onChange={(event) =>
                      change(day.weekday, { start: event.target.value || null })
                    }
                    required
                  />
                  to
                  <input
                    className={timeClass}
                    type="time"
                    aria-label={`${name} end`}
                    value={day.end ?? ""}
                    onChange={(event) =>
                      change(day.weekday, { end: event.target.value || null })
                    }
                    required
                  />
                </span>
              ) : (
                <span className="text-zinc-600 dark:text-zinc-400">Closed</span>
              )}
            </div>
          );
        })}
      </fieldset>
      <ErrorText>{error}</ErrorText>
      <SuccessText>{message}</SuccessText>
      {readOnly ? null : (
        <button className={buttonClass} type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save hours"}
        </button>
      )}
    </form>
  );
}
