"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { signUpErrorMessage } from "@/lib/account";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { buttonClass, ErrorText, inputClass } from "../owner/ui";
import { ResendConfirmation } from "../resend-confirmation";

export function SignupForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();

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
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: `${window.location.origin}/account` },
      });
      if (signUpError) {
        setError(signUpErrorMessage(signUpError));
        return;
      }
      setPassword("");
      if (data.session) {
        router.push("/account");
        return;
      }
      setSentTo(email.trim());
    } catch {
      setError("Could not reach the sign-up service. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (sentTo) {
    // Supabase answers the same way for existing accounts, so cover both cases.
    return (
      <div className="mt-6 space-y-3 text-sm">
        <p className="break-words" role="status">
          Check <strong>{sentTo}</strong> for a confirmation link, then open it to
          finish.
        </p>
        <p>
          No email? You may already have an account.{" "}
          <Link className="underline" href="/login">
            Try signing in
          </Link>
          , or ask for the email again.
        </p>
        <ResendConfirmation email={sentTo} />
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
      <label className="block">
        Password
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
        {pending ? "Creating account..." : "Create account"}
      </button>
      <p>
        Already have an account?{" "}
        <Link className="underline" href="/login">
          Sign in
        </Link>
      </p>
    </form>
  );
}
