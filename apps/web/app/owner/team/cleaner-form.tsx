"use client";

import { FormEvent, useState } from "react";
import { errorMessage } from "@/lib/api";
import { ownerRequest, type Cleaner } from "@/lib/owner";
import { buttonClass, cardClass, ErrorText, inputClass, SuccessText } from "../ui";

/** Adds a cleaner, or edits the one passed in. */
export function CleanerForm({
  cleaner,
  onSaved,
}: {
  cleaner?: Cleaner;
  onSaved: (cleaner: Cleaner) => void;
}) {
  const [fullName, setFullName] = useState(cleaner?.fullName ?? "");
  const [phone, setPhone] = useState(cleaner?.phone ?? "");
  const [email, setEmail] = useState(cleaner?.email ?? "");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");
    const trimmedEmail = email.trim();
    try {
      const data = await ownerRequest<{ cleaner: Cleaner }>(
        cleaner ? `/cleaners/${cleaner.id}` : "/cleaners",
        {
          method: cleaner ? "PATCH" : "POST",
          body: {
            fullName,
            phone,
            email: trimmedEmail || (cleaner ? null : undefined),
          },
        },
      );
      if (!cleaner) {
        setFullName("");
        setPhone("");
        setEmail("");
      }
      setMessage(cleaner ? "Details saved." : `${data.cleaner.fullName} added.`);
      onSaved(data.cleaner);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className={`${cardClass} space-y-3`} onSubmit={onSubmit}>
      <h2 className="text-base font-medium">{cleaner ? "Details" : "Add cleaner"}</h2>
      <label className="block">
        Full name
        <input
          className={inputClass}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          minLength={2}
          maxLength={120}
          required
        />
      </label>
      <label className="block">
        Phone
        <input
          className={inputClass}
          type="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          minLength={7}
          maxLength={32}
          required
        />
      </label>
      <label className="block">
        Email (optional)
        <input
          className={inputClass}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={254}
        />
        <span className="mt-1 block text-xs text-zinc-600 dark:text-zinc-400">
          {cleaner?.hasLogin
            ? "Changing this email removes the current account's access."
            : "The cleaner gets access by signing in with this email."}
        </span>
      </label>
      <ErrorText>{error}</ErrorText>
      <SuccessText>{message}</SuccessText>
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? "Saving..." : cleaner ? "Save details" : "Add cleaner"}
      </button>
    </form>
  );
}
