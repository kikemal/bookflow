"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useMe } from "@/lib/account";
import { buttonClass, ErrorText, Loading, OwnerPageShell } from "./ui";

/** Guides the visitor to the next step. The API still authorizes every request. */
export function OwnerGate({ children }: { children: ReactNode }) {
  const state = useMe();

  if (state.status === "ready" && state.me.membership.role === "owner") {
    return children;
  }

  return (
    <OwnerPageShell title="Business workspace">
      {state.status === "loading" ? (
        <Loading label="Checking your account..." />
      ) : state.status === "error" ? (
        <ErrorText>{state.error}</ErrorText>
      ) : state.status === "signed-out" ? (
        <>
          <p className="text-sm">Sign in to manage your business.</p>
          <p className="flex flex-wrap items-center gap-4 text-sm">
            <Link className={buttonClass} href="/login">
              Sign in
            </Link>
            <Link className="underline" href="/signup">
              Create account
            </Link>
          </p>
        </>
      ) : state.me.membership.role === "cleaner" ? (
        <p className="text-sm">
          This account belongs to a cleaner. Only the business owner can use this area.{" "}
          <Link className="underline" href="/cleaner">
            Open my jobs
          </Link>
        </p>
      ) : (
        <>
          <p className="text-sm">Your account has no business yet.</p>
          <p>
            <Link className={buttonClass} href="/business/new">
              Set up your business
            </Link>
          </p>
        </>
      )}
    </OwnerPageShell>
  );
}
