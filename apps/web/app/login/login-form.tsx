"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createBrowserSupabaseClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { ErrorText } from "../owner/ui";
import { ResendConfirmation } from "../resend-confirmation";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState("");
  const [pending, setPending] = useState(false);
  const configured = isSupabaseConfigured();
  const router = useRouter();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      setMessage(
        "Supabase Auth is not configured yet. Add the public project URL and anon key.",
      );
      return;
    }

    setPending(true);
    setMessage(null);
    setUnconfirmedEmail("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setPending(false);

    if (error) {
      const unconfirmed = error.code === "email_not_confirmed";
      setUnconfirmedEmail(unconfirmed ? email.trim() : "");
      setMessage(
        unconfirmed
          ? "Confirm your email first. Open the link we sent you, then sign in."
          : "Sign-in failed. Check the email and password.",
      );
      return;
    }

    router.push("/account");
  }

  return (
    <form className="mt-6 space-y-4" onSubmit={onSubmit}>
      {!configured ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          Authentication is waiting for a Supabase project. Placeholder environment
          values are not enough to sign in.
        </p>
      ) : null}
      <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
        Email
        <input
          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </label>
      <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
        Password
        <input
          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </label>
      <button
        className="w-full rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-50 dark:text-zinc-950"
        type="submit"
        disabled={pending}
      >
        {pending ? "Signing in..." : "Sign in"}
      </button>
      <ErrorText>{message}</ErrorText>
      {unconfirmedEmail ? (
        <ResendConfirmation email={unconfirmedEmail} key={unconfirmedEmail} />
      ) : null}
      <p className="text-sm">
        <Link className="underline" href="/forgot-password">
          Forgot password?
        </Link>
      </p>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        New to BookFlow?{" "}
        <Link className="underline" href="/signup">
          Create account
        </Link>
      </p>
    </form>
  );
}
