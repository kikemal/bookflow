"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { errorMessage } from "@/lib/api";
import { utcToZonedInput, zonedInputToUtc } from "@/lib/booking";
import {
  ownerRequest,
  useOwnerData,
  type Cleaner,
  type OwnerBooking,
  type OwnerBookingDetail,
} from "@/lib/owner";
import {
  buttonClass,
  cardClass,
  ErrorText,
  focusOnMount,
  inputClass,
  Loading,
  secondaryButtonClass,
} from "../../ui";

export type BookingActionProps = {
  booking: OwnerBooking;
  onChange: (detail: OwnerBookingDetail, message: string) => void;
};

/** Posts one booking action and reports the updated booking. */
export function useBookingAction({ booking, onChange }: BookingActionProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function run(action: string, body: () => object, message: string) {
    setPending(true);
    setError("");
    try {
      const detail = await ownerRequest<OwnerBookingDetail>(
        `/bookings/${booking.id}/${action}`,
        { method: "POST", body: body() },
      );
      onChange(detail, message);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return { pending, error, run };
}

export function BookingActions(props: BookingActionProps) {
  const { booking } = props;
  if (booking.status === "pending") {
    return (
      <>
        <ApproveForm {...props} />
        <div className="flex flex-wrap items-start gap-3">
          <ReasonForm
            {...props}
            action="reject"
            title="Reject booking"
            confirmLabel="Yes, reject booking"
            message="Booking rejected."
          />
          <CancelForm {...props} />
        </div>
      </>
    );
  }
  if (booking.status === "confirmed") {
    return booking.cancellationRequest?.status === "pending" ? (
      <DecisionForm {...props} />
    ) : (
      <CancelForm {...props} />
    );
  }
  return null;
}

function ApproveForm(props: BookingActionProps) {
  const { booking } = props;
  const { data, error: loadError } = useOwnerData<{ cleaners: Cleaner[] }>("/cleaners");
  const [cleanerId, setCleanerId] = useState("");
  const [start, setStart] = useState(() =>
    utcToZonedInput(booking.preferredStartAt, booking.timezone),
  );
  const { pending, error, run } = useBookingAction(props);
  const cleaners = data?.cleaners.filter((cleaner) => cleaner.isActive);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(
      "approve",
      () => ({
        cleanerId,
        scheduledStartAt: zonedInputToUtc(start, booking.timezone),
      }),
      "Booking confirmed.",
    );
  }

  return (
    <section className={cardClass}>
      <h2 className="text-base font-medium">Approve and assign a cleaner</h2>
      {!cleaners ? (
        <div className="mt-3">
          {loadError ? (
            <ErrorText>{loadError}</ErrorText>
          ) : (
            <Loading label="Loading cleaners..." />
          )}
        </div>
      ) : !cleaners.length ? (
        <p className="mt-3">
          You need an active cleaner first.{" "}
          <Link className="underline" href="/owner/team">
            Add a cleaner
          </Link>
        </p>
      ) : (
        <form className="mt-3 space-y-4" onSubmit={onSubmit}>
          <label className="block">
            Cleaner
            <select
              className={inputClass}
              value={cleanerId}
              onChange={(event) => setCleanerId(event.target.value)}
              required
            >
              <option value="">Choose a cleaner</option>
              {cleaners.map((cleaner) => (
                <option key={cleaner.id} value={cleaner.id}>
                  {cleaner.fullName}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Start time ({booking.timezone})
            <input
              className={inputClass}
              type="datetime-local"
              value={start}
              onChange={(event) => setStart(event.target.value)}
              required
            />
          </label>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            The job takes {booking.durationMinutes} minutes. It must fit the{" "}
            <Link className="underline" href="/owner/hours">
              opening hours
            </Link>{" "}
            and the cleaner&apos;s working hours.
          </p>
          <ErrorText>{error}</ErrorText>
          <button className={buttonClass} type="submit" disabled={pending}>
            {pending ? "Confirming..." : "Confirm booking"}
          </button>
        </form>
      )}
    </section>
  );
}

function ReasonField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      Reason (optional, shown to the customer)
      <textarea
        className={inputClass}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={500}
      />
    </label>
  );
}

function CancelForm(props: BookingActionProps) {
  return (
    <ReasonForm
      {...props}
      action="cancel"
      title="Cancel booking"
      confirmLabel="Yes, cancel booking"
      message="Booking cancelled."
    />
  );
}

function ReasonForm({
  action,
  title,
  confirmLabel,
  message,
  ...props
}: BookingActionProps & {
  action: "reject" | "cancel";
  title: string;
  confirmLabel: string;
  message: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, error, run } = useBookingAction(props);

  if (!open) {
    return (
      <button
        className={secondaryButtonClass}
        type="button"
        onClick={() => setOpen(true)}
      >
        {title}
      </button>
    );
  }

  return (
    <form
      className={`${cardClass} space-y-4`}
      onSubmit={(event) => {
        event.preventDefault();
        void run(action, () => ({ reason }), message);
      }}
    >
      <h2 className="text-base font-medium" ref={focusOnMount} tabIndex={-1}>
        {title}
      </h2>
      <p>This cannot be undone.</p>
      <ReasonField value={reason} onChange={setReason} />
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-3">
        <button
          className="rounded-lg bg-red-700 px-4 py-2 font-medium text-white disabled:opacity-60"
          type="submit"
          disabled={pending}
        >
          {pending ? "Saving..." : confirmLabel}
        </button>
        <button
          className={secondaryButtonClass}
          type="button"
          disabled={pending}
          onClick={() => setOpen(false)}
        >
          Go back
        </button>
      </div>
    </form>
  );
}

function DecisionForm(props: BookingActionProps) {
  const [reason, setReason] = useState("");
  const { pending, error, run } = useBookingAction(props);
  const request = props.booking.cancellationRequest;

  return (
    <section className={`${cardClass} space-y-4`}>
      <h2 className="text-base font-medium">The customer asked to cancel</h2>
      <p className="break-words">Their reason: {request?.reason ?? "Not given"}</p>
      <ReasonField value={reason} onChange={setReason} />
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-3">
        <button
          className="rounded-lg bg-red-700 px-4 py-2 font-medium text-white disabled:opacity-60"
          type="button"
          disabled={pending}
          onClick={() =>
            void run(
              "cancellation-decision",
              () => ({ decision: "approve", reason }),
              "Booking cancelled.",
            )
          }
        >
          Agree and cancel booking
        </button>
        <button
          className={secondaryButtonClass}
          type="button"
          disabled={pending}
          onClick={() =>
            void run(
              "cancellation-decision",
              () => ({ decision: "reject", reason }),
              "Request declined. The booking stays confirmed.",
            )
          }
        >
          Decline and keep booking
        </button>
      </div>
    </section>
  );
}
