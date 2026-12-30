"use client";

import Link from "next/link";
import { useState } from "react";
import { useMe } from "@/lib/account";
import { errorMessage } from "@/lib/api";
import { authorizedRequest, useApiData } from "@/lib/api-data";
import { formatBookingTime, formatStatus } from "@/lib/booking";
import {
  buttonClass,
  cardClass,
  ErrorText,
  focusOnMount,
  Loading,
  secondaryButtonClass,
  SuccessText,
} from "../owner/ui";

type Job = {
  id: string;
  status: string;
  businessName: string;
  timezone: string;
  serviceName: string;
  scheduledStartAt: string;
  scheduledEndAt: string | null;
  durationMinutes: number;
  customerName: string;
  address: string;
  instructions: string | null;
  cancellationRequested: boolean;
};

export function CleanerJobs() {
  const state = useMe();

  if (state.status === "loading") {
    return <Loading label="Checking your account..." />;
  }
  if (state.status === "error") {
    return <ErrorText>{state.error}</ErrorText>;
  }
  if (state.status === "signed-out") {
    return (
      <>
        <p className="text-sm">Sign in to see your jobs.</p>
        <p>
          <Link className={buttonClass} href="/login">
            Sign in
          </Link>
        </p>
      </>
    );
  }
  if (state.me.membership.role !== "cleaner") {
    return (
      <p className="text-sm">
        This account is not linked to a cleaner. Ask your business to add{" "}
        {state.me.user.email ?? "your email"} to its team.
      </p>
    );
  }
  return <JobLists />;
}

function JobLists() {
  const { data, error, setData } = useApiData<{ jobs: Job[] }>("/cleaner/jobs");

  if (!data) {
    return error ? (
      <ErrorText>{error}</ErrorText>
    ) : (
      <Loading label="Loading your jobs..." />
    );
  }

  const isOpen = (job: Job) =>
    job.status === "confirmed" || job.status === "in_progress";
  const open = data.jobs.filter(isOpen);
  const past = data.jobs.filter((job) => !isOpen(job)).reverse();
  const replace = (updated: Job) =>
    setData({ jobs: data.jobs.map((job) => (job.id === updated.id ? updated : job)) });

  return (
    <>
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Current and upcoming</h2>
        {open.length ? (
          <ul className="space-y-3">
            {open.map((job) => (
              <li key={job.id}>
                <JobCard job={job} onChange={replace} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">No jobs assigned to you right now.</p>
        )}
      </section>
      {past.length ? (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Past</h2>
          <ul className="space-y-3">
            {past.map((job) => (
              <li className={cardClass} key={job.id}>
                <p className="font-medium">{job.serviceName}</p>
                <p className="mt-1">
                  {formatStatus(job.status)} ·{" "}
                  {formatBookingTime(job.scheduledStartAt, job.timezone)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function JobCard({ job, onChange }: { job: Job; onChange: (job: Job) => void }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const starting = job.status === "confirmed";

  async function run() {
    setPending(true);
    setError("");
    try {
      const action = starting ? "start" : "complete";
      const result = await authorizedRequest<{ job: Job }>(
        `/cleaner/jobs/${job.id}/${action}`,
        { method: "POST" },
      );
      setConfirming(false);
      setMessage(starting ? "Job started." : "");
      onChange(result.job);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  const rows: [string, string][] = [
    ["Status", formatStatus(job.status)],
    ["Start", formatBookingTime(job.scheduledStartAt, job.timezone)],
    ["Duration", `${job.durationMinutes} minutes`],
    ["Customer", job.customerName],
    ["Address", job.address],
    ["Instructions", job.instructions ?? "None"],
  ];

  return (
    <article className={cardClass}>
      <h3 className="text-base font-medium">{job.serviceName}</h3>
      <dl className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
        {rows.map(([label, value]) => (
          <div className="contents" key={label}>
            <dt className="text-zinc-600 dark:text-zinc-400">{label}</dt>
            <dd className="mb-1 break-words sm:mb-0">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 space-y-3">
        {job.cancellationRequested ? (
          <p>
            The customer asked to cancel. Wait for {job.businessName} to decide before
            you start.
          </p>
        ) : confirming ? (
          <>
            <p ref={focusOnMount} tabIndex={-1}>
              {starting
                ? "Start this job now? It can't be cancelled after that."
                : "Is this job finished? This cannot be undone."}
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                className={buttonClass}
                type="button"
                disabled={pending}
                onClick={() => void run()}
              >
                {pending
                  ? "Saving..."
                  : starting
                    ? "Yes, start job"
                    : "Yes, complete job"}
              </button>
              <button
                className={secondaryButtonClass}
                type="button"
                disabled={pending}
                onClick={() => setConfirming(false)}
              >
                Go back
              </button>
            </div>
          </>
        ) : (
          <button
            className={buttonClass}
            type="button"
            onClick={() => setConfirming(true)}
          >
            {starting ? "Start job" : "Complete job"}
          </button>
        )}
        <SuccessText>{message}</SuccessText>
        <ErrorText>{error}</ErrorText>
      </div>
    </article>
  );
}
