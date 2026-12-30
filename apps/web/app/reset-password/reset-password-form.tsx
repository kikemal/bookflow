"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { isFailedAuthRedirectHash, newPasswordErrorMessage } from "@/lib/account";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { buttonClass, ErrorText, inputClass, Loading, SuccessText } from "../owner/ui";

type State =
  | { status: "loading" }
  | { status: "no-session" }
  | { status: "done" }
  | { status: "ready"; email: string };

/** The Supabase client signs the user in from the emailed link before this loads. */
async function readState(): Promise<State> {
  if (isFailedAuthRedirectHash(window.location.hash)) {
    return { status: "no-session" };
  }
  try {
    const result = await createBrowserSupabaseClient()?.auth.getSession();
    const user = result?.data.session?.user;
    return user
      ? { status: "ready", email: user.email ?? "your account" }
      : { status: "no-session" };
  } catch {
    return { status: "no-session" };
  }
}

export function ResetPasswordForm() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void readState().then((next) => {
      if (!cancelled) setState(next);
    });
    // Next.js keeps hidden pages mounted, so clear the password when leaving.
    return () => {
      cancelled = true;
      setState({ status: "loading" });
      setPassword("");
      setError("");
    };
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const result = await createBrowserSupabaseClient()?.auth.updateUser({ password });
      if (!result || result.error) {
        setError(newPasswordErrorMessage(result?.error));
        return;
      }
      setPassword("");
      setState({ status: "done" });
    } catch {
      setError(newPasswordErrorMessage());
    } finally {
      setPending(false);
    }
  }

  if (state.status === "loading") {
    return (
      <div className="mt-6">
        <Loading label="Checking your link..." />
      </div>
    );
  }
  if (state.status === "no-session") {
    return (
      <div className="mt-6 space-y-3 text-sm">
        <ErrorText>This link is invalid, was already used, or has expired.</ErrorText>
        <p>
          <Link className="underline" href="/forgot-password">
            Get a new link
          </Link>
        </p>
      </div>
    );
  }
  if (state.status === "done") {
    return (
      <div className="mt-6 space-y-3 text-sm">
        <SuccessText>Your password was changed. You are signed in.</SuccessText>
        <p>
          <Link className="underline" href="/account">
            Go to your account
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form className="mt-6 space-y-4 text-sm" onSubmit={onSubmit}>
      <p className="break-words">
        For <strong>{state.email}</strong>
      </p>
      <label className="block">
        New password
        <input
          className={inputClass}
          type="password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={8}
          maxLength={72}
          required
        />
        <span className="mt-1 block text-xs text-zinc-600 dark:text-zinc-400">
          At least 8 characters.
        </span>
      </label>
      <ErrorText>{error}</ErrorText>
      <button className={`${buttonClass} w-full`} type="submit" disabled={pending}>
        {pending ? "Saving..." : "Save new password"}
      </button>
    </form>
  );
}
