"use client";

import { useState } from "react";
import { authEmailErrorMessage } from "@/lib/account";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { ErrorText, secondaryButtonClass, SuccessText } from "./owner/ui";

/** Sends the sign-up confirmation email again. */
export function ResendConfirmation({ email }: { email: string }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onResend() {
    setPending(true);
    setMessage("");
    setError("");
    try {
      const result = await createBrowserSupabaseClient()?.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${window.location.origin}/account` },
      });
      if (!result || result.error) {
        setError(authEmailErrorMessage(result?.error));
        return;
      }
      setMessage("We sent a new link. Use the newest email.");
    } catch {
      setError(authEmailErrorMessage());
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        className={secondaryButtonClass}
        type="button"
        disabled={pending}
        onClick={() => void onResend()}
      >
        {pending ? "Sending..." : "Send a new link"}
      </button>
      <SuccessText>{message}</SuccessText>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
