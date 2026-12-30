"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isFailedAuthRedirectHash, useMe, type Me } from "@/lib/account";
import { apiRequest, errorMessage } from "@/lib/api";
import { formatBookingTime, formatStatus, type CustomerBooking } from "@/lib/booking";
import { createBrowserSupabaseClient, getAccessToken } from "@/lib/supabase/client";
import { buttonClass, ErrorText, Loading, secondaryButtonClass } from "../owner/ui";

const roleLabels: Record<Me["membership"]["role"], string> = {
  owner: "Business owner",
  cleaner: "Cleaner",
  customer: "Customer",
  authenticated: "Customer",
};

export function AccountPanel() {
  const state = useMe();
  const [linkFailed, setLinkFailed] = useState(false);

  useEffect(() => {
    if (!isFailedAuthRedirectHash(window.location.hash)) {
      return;
    }
    window.history.replaceState(null, "", window.location.pathname);
    // The URL fragment is only readable in the browser, after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLinkFailed(true);
  }, []);

  return (
    <div className="mt-4 space-y-5 text-sm text-zinc-700 dark:text-zinc-300">
      {linkFailed && state.status === "signed-out" ? (
        <ErrorText>
          That confirmation link is invalid or has expired. Try signing in, or create
          the account again to get a new link.
        </ErrorText>
      ) : null}
      {state.status === "loading" ? (
        <Loading label="Loading account..." />
      ) : state.status === "error" ? (
        <>
          <ErrorText>Your account could not be loaded. {state.error}</ErrorText>
          <SignOutButton />
        </>
      ) : state.status === "signed-out" ? (
        <>
          <p>You are not signed in.</p>
          <p className="flex flex-wrap items-center gap-4">
            <Link className={buttonClass} href="/login">
              Sign in
            </Link>
            <Link className="underline" href="/signup">
              Create account
            </Link>
          </p>
        </>
      ) : (
        <SignedInAccount me={state.me} />
      )}
    </div>
  );
}

function SignedInAccount({ me }: { me: Me }) {
  const { role } = me.membership;
  return (
    <>
      <dl className="space-y-2">
        <div>
          <dt className="font-medium text-zinc-950 dark:text-zinc-50">Email</dt>
          <dd className="break-words">{me.user.email ?? "No email on this account"}</dd>
        </div>
        <div>
          <dt className="font-medium text-zinc-950 dark:text-zinc-50">Account type</dt>
          <dd>{roleLabels[role]}</dd>
        </div>
      </dl>
      {role === "owner" ? (
        <p>
          <Link className={buttonClass} href="/owner">
            Open business workspace
          </Link>
        </p>
      ) : role === "cleaner" ? (
        <p>
          <Link className={buttonClass} href="/cleaner">
            Open my jobs
          </Link>
        </p>
      ) : (
        <p>
          Run a cleaning business?{" "}
          <Link className="underline" href="/business/new">
            Set up your business
          </Link>
        </p>
      )}
      <Bookings />
      <SignOutButton />
    </>
  );
}

function Bookings() {
  const [bookings, setBookings] = useState<CustomerBooking[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const token = await getAccessToken();
      return apiRequest<{ bookings: CustomerBooking[] }>("/api/v1/customer/bookings", {
        token,
      });
    }
    load()
      .then((result) => {
        if (!cancelled) setBookings(result.bookings);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(`Your bookings could not be loaded. ${errorMessage(caught)}`);
        }
      });
    return () => {
      cancelled = true;
      setBookings(null);
      setError("");
    };
  }, []);

  return (
    <section>
      <h2 className="font-medium text-zinc-950 dark:text-zinc-50">Your bookings</h2>
      <div className="mt-2">
        {error ? (
          <ErrorText>{error}</ErrorText>
        ) : !bookings ? (
          <Loading label="Loading bookings..." />
        ) : bookings.length ? (
          <ul className="space-y-2">
            {bookings.map((booking) => (
              <li key={booking.id}>
                <Link
                  className="block rounded-lg border border-zinc-200 p-3 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                  href={`/bookings/${booking.id}`}
                >
                  <span className="font-medium underline">{booking.serviceName}</span> ·{" "}
                  {formatStatus(booking.status)}
                  <span className="mt-1 block">
                    {booking.businessName} ·{" "}
                    {formatBookingTime(
                      booking.scheduledStartAt ?? booking.preferredStartAt,
                      booking.timezone,
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            No bookings yet.{" "}
            <Link className="underline" href="/businesses">
              Browse businesses
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}

function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function onSignOut() {
    setPending(true);
    setError("");
    try {
      const result = await createBrowserSupabaseClient()?.auth.signOut({
        scope: "local",
      });
      if (result?.error) throw result.error;
      router.push("/login");
    } catch {
      setError("You could not be signed out. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        className={secondaryButtonClass}
        type="button"
        onClick={() => void onSignOut()}
        disabled={pending}
      >
        {pending ? "Signing out..." : "Sign out"}
      </button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
