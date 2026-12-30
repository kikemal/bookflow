"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiRequest, errorMessage } from "@/lib/api";
import { tokenFromHash, type CustomerBooking } from "@/lib/booking";
import { BookingDetails } from "../booking-details";

function guestRequest(
  action: "access" | "cancel" | "cancellation-requests",
  token: string,
  reason?: string,
) {
  return apiRequest<{ booking: CustomerBooking }>(`/api/v1/guest-bookings/${action}`, {
    method: "POST",
    body: { token, reason },
  });
}

export function GuestBookingPanel() {
  const [token, setToken] = useState("");
  // Cancellation always uses the token that loaded the booking on screen.
  const [loaded, setLoaded] = useState<{
    token: string;
    booking: CustomerBooking;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadBooking(accessToken: string) {
    setLoading(true);
    setError("");
    setLoaded(null);
    try {
      const { booking } = await guestRequest("access", accessToken);
      setLoaded({ token: accessToken, booking });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initial = tokenFromHash(window.location.hash);
    let cancelled = false;
    async function loadInitial() {
      try {
        const result = initial ? await guestRequest("access", initial) : await null;
        if (!cancelled && result) {
          setLoaded({ token: initial, booking: result.booking });
        }
      } catch (caught) {
        if (!cancelled) {
          setError(errorMessage(caught));
        }
      } finally {
        if (!cancelled) {
          setToken(initial);
          setLoading(false);
        }
      }
    }
    void loadInitial();
    // Next.js keeps hidden pages mounted, so clear state when leaving.
    return () => {
      cancelled = true;
      setToken("");
      setLoaded(null);
      setError("");
      setLoading(true);
    };
  }, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadBooking(token.trim());
  }

  async function onCancel() {
    if (!loaded) {
      return;
    }
    const { booking } = await guestRequest("cancel", loaded.token);
    setLoaded({ token: loaded.token, booking });
  }

  async function onRequestCancellation(reason: string) {
    if (!loaded) {
      return;
    }
    const { booking } = await guestRequest(
      "cancellation-requests",
      loaded.token,
      reason,
    );
    setLoaded({ token: loaded.token, booking });
  }

  return (
    <div className="mt-6 space-y-4">
      <form className="space-y-3" onSubmit={onSubmit}>
        <label className="block text-sm">
          Guest access token
          <input
            className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            minLength={20}
            required
          />
        </label>
        <button
          className="rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-50 dark:text-zinc-950"
          type="submit"
          disabled={loading}
        >
          {loading ? "Loading..." : "View booking"}
        </button>
      </form>
      {error ? (
        <p className="text-sm text-red-700 dark:text-red-400" role="alert">
          {error}
        </p>
      ) : null}
      {loaded ? (
        <BookingDetails
          key={loaded.booking.id}
          booking={loaded.booking}
          onCancel={onCancel}
          onRequestCancellation={onRequestCancellation}
        />
      ) : !error && !loading ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400" role="status">
          Enter the guest access token you received when you booked.
        </p>
      ) : null}
    </div>
  );
}
