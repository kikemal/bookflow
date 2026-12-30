"use client";

import Link from "next/link";
import { useState } from "react";
import { errorMessage } from "@/lib/api";
import { ownerRequest, useOwnerData, type Cleaner } from "@/lib/owner";
import { cardClass, ErrorText, Loading, secondaryButtonClass } from "../../ui";
import { WeeklyHoursForm } from "../../weekly-hours-form";
import { CleanerForm } from "../cleaner-form";
import { UnavailabilityPanel } from "./unavailability-panel";

export function CleanerPanel({ cleanerId }: { cleanerId: string }) {
  const path = `/cleaners/${encodeURIComponent(cleanerId)}`;
  const { data, error, setData } = useOwnerData<{ cleaner: Cleaner }>(path);
  const cleaner = data?.cleaner;

  return (
    <>
      <Link className="text-sm underline" href="/owner/team">
        Back to team
      </Link>
      {cleaner ? (
        <>
          <p className="text-lg font-medium">
            {cleaner.fullName}
            {cleaner.isActive ? "" : " (deactivated)"}
          </p>
          {cleaner.isActive ? (
            <CleanerForm
              cleaner={cleaner}
              onSaved={(saved) => setData({ cleaner: saved })}
            />
          ) : (
            <p className="text-sm">
              This cleaner can&apos;t be edited or assigned to new jobs.
            </p>
          )}
          <WeeklyHoursForm
            path={`${path}/working-hours`}
            title="Weekly working hours"
            openLabel="working"
            readOnly={!cleaner.isActive}
          />
          <UnavailabilityPanel
            path={`${path}/unavailability`}
            canAdd={cleaner.isActive}
          />
          {cleaner.isActive ? (
            <DeactivateCleaner
              path={path}
              onDone={(saved) => setData({ cleaner: saved })}
            />
          ) : null}
        </>
      ) : error ? (
        <ErrorText>{error}</ErrorText>
      ) : (
        <Loading label="Loading cleaner..." />
      )}
    </>
  );
}

function DeactivateCleaner({
  path,
  onDone,
}: {
  path: string;
  onDone: (cleaner: Cleaner) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function deactivate() {
    setPending(true);
    setError("");
    try {
      const data = await ownerRequest<{ cleaner: Cleaner }>(`${path}/deactivate`, {
        method: "POST",
      });
      onDone(data.cleaner);
    } catch (caught) {
      setError(errorMessage(caught));
      setPending(false);
    }
  }

  return (
    <section className={`${cardClass} space-y-3`}>
      <h2 className="text-base font-medium">Deactivate cleaner</h2>
      <p>They lose access right away and can&apos;t be reactivated here.</p>
      <ErrorText>{error}</ErrorText>
      {confirming ? (
        <div className="flex flex-wrap gap-2">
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
      ) : (
        <button
          className={secondaryButtonClass}
          type="button"
          onClick={() => setConfirming(true)}
        >
          Deactivate
        </button>
      )}
    </section>
  );
}
