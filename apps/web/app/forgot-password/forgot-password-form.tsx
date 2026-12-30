"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { authEmailErrorMessage } from "@/lib/account";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { buttonClass, ErrorText, inputClass } from "../owner/ui";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  // Next.js keeps hidden pages mounted, so show the form again after leaving.
  useEffect(() => () => setSentTo(""), []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      setError("Supabase Auth is not configured yet.");
      return;
    }

    setPending(true);
    setError("");
    try {
      const address = email.trim();
      const { error: sendError } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (sendError) {
        setError(authEmailErrorMessage(sendError));
        return;
      }
      setSentTo(address);
    } catch {
      setError(authEmailErrorMessage());
    } finally {
      setPending(false);
    }
  }

  if (sentTo) {
    // Never says whether the account exists.
    return (
      <div className="mt-6 space-y-3 text-sm">
        <p className="break-words" role="status">
          If <strong>{sentTo}</strong> has an account, we sent it a link to set a new
          password.
        </p>
        <p>
          <Link className="underline" href="/login">
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form className="mt-6 space-y-4 text-sm" onSubmit={onSubmit}>
      <label className="block">
        Email
        <input
          className={inputClass}
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={254}
          required
        />
      </label>
      <ErrorText>{error}</ErrorText>
      <button className={`${buttonClass} w-full`} type="submit" disabled={pending}>
        {pending ? "Sending..." : "Send link"}
      </button>
      <p>
        <Link className="underline" href="/login">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
