"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { slugify, useMe } from "@/lib/account";
import { errorMessage } from "@/lib/api";
import { ownerRequest } from "@/lib/owner";
import { buttonClass, cardClass, ErrorText, inputClass, Loading } from "../../owner/ui";

const DEFAULT_TIMEZONE = "Africa/Addis_Ababa";
const DEFAULT_CURRENCY = "ETB";

export function BusinessSetup() {
  const state = useMe();

  if (state.status === "loading") {
    return <Loading label="Checking your account..." />;
  }
  if (state.status === "error") {
    return <ErrorText>{state.error}</ErrorText>;
  }
  if (state.status === "signed-out") {
    return (
      <p className="text-sm">
        <Link className="underline" href="/login">
          Sign in
        </Link>{" "}
        or{" "}
        <Link className="underline" href="/signup">
          create an account
        </Link>{" "}
        first.
      </p>
    );
  }
  if (state.me.membership.role === "owner") {
    return (
      <p className="text-sm">
        You already have a business.{" "}
        <Link className="underline" href="/owner">
          Open your workspace
        </Link>
      </p>
    );
  }
  if (state.me.membership.role === "cleaner") {
    return (
      <p className="text-sm">
        This account belongs to a cleaner. Use a different account to run a business.
      </p>
    );
  }
  return <BusinessForm />;
}

function options(kind: "timeZone" | "currency", fallback: string) {
  return [...new Set([fallback, ...Intl.supportedValuesOf(kind)])].sort();
}

function BusinessForm() {
  const [fields, setFields] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    description: "",
    timezone: DEFAULT_TIMEZONE,
    currency: DEFAULT_CURRENCY,
  });
  // Null until edited, so the address follows the business name.
  const [customSlug, setCustomSlug] = useState<string | null>(null);
  const [timezones] = useState(() => options("timeZone", DEFAULT_TIMEZONE));
  const [currencies] = useState(() => options("currency", DEFAULT_CURRENCY));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const slug = customSlug ?? slugify(fields.name);

  function bind(name: keyof typeof fields) {
    return {
      className: inputClass,
      value: fields[name],
      onChange: (event: { target: { value: string } }) =>
        setFields((current) => ({ ...current, [name]: event.target.value })),
    };
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      await ownerRequest("/onboarding", {
        method: "POST",
        body: {
          name: fields.name,
          slug,
          phone: fields.phone,
          email: fields.email.trim() || undefined,
          address: fields.address.trim() || undefined,
          description: fields.description.trim() || undefined,
          timezone: fields.timezone,
          currency: fields.currency,
        },
      });
      router.push("/owner/services");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className={`${cardClass} space-y-4`} onSubmit={onSubmit}>
      <label className="block">
        Business name
        <input
          {...bind("name")}
          autoComplete="organization"
          minLength={2}
          maxLength={120}
          required
        />
      </label>
      <label className="block">
        Web address
        <input
          className={inputClass}
          value={slug}
          onChange={(event) => setCustomSlug(event.target.value.toLowerCase())}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          title="Use lowercase letters, numbers, and single hyphens."
          autoComplete="off"
          spellCheck={false}
          maxLength={120}
          required
        />
        <span className="mt-1 block text-xs break-all text-zinc-600 dark:text-zinc-400">
          Customers will book at /businesses/{slug || "your-business"}
        </span>
      </label>
      <label className="block">
        Phone
        <input
          {...bind("phone")}
          type="tel"
          autoComplete="tel"
          minLength={7}
          maxLength={32}
          required
        />
      </label>
      <label className="block">
        Contact email (optional)
        <input {...bind("email")} type="email" autoComplete="email" maxLength={254} />
      </label>
      <label className="block">
        Address (optional)
        <input {...bind("address")} autoComplete="street-address" maxLength={300} />
      </label>
      <label className="block">
        Description (optional)
        <textarea {...bind("description")} maxLength={2000} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          Timezone
          <select {...bind("timezone")}>
            {timezones.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label className="block">
          Currency
          <select {...bind("currency")}>
            {currencies.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">
        Your business name, phone, email, address, and description are shown publicly.
      </p>
      <ErrorText>{error}</ErrorText>
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? "Creating business..." : "Create business"}
      </button>
    </form>
  );
}
