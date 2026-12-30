"use client";

import { useEffect, useState } from "react";
import { apiRequest, errorMessage } from "./api";
import { getAccessToken } from "./supabase/client";

export type Me = {
  user: { id: string; email: string | null };
  membership: {
    role: "owner" | "cleaner" | "customer" | "authenticated";
    businessId: string | null;
  };
};

export type MeState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error"; error: string }
  | { status: "ready"; me: Me };

/** The signed-in user and their role, as resolved by the API. */
export function useMe(): MeState {
  const [state, setState] = useState<MeState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<MeState> {
      try {
        const token = await getAccessToken();
        return token
          ? { status: "ready", me: await apiRequest<Me>("/api/v1/me", { token }) }
          : { status: "signed-out" };
      } catch (caught) {
        return { status: "error", error: errorMessage(caught) };
      }
    }
    void load().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
      setState({ status: "loading" });
    };
  }, []);

  return state;
}

/** Suggests a public web address that matches the API's slug format. */
export function slugify(name: string) {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function signUpErrorMessage(error: { code?: string; message: string }) {
  switch (error.code) {
    case "weak_password":
      return error.message;
    case "user_already_exists":
    case "email_exists":
      return "That email already has an account. Sign in instead.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many attempts. Wait a while, then try again.";
    case "email_address_not_authorized":
      return "This project can't send email to that address yet.";
    case "email_address_invalid":
      return "Use a different, valid email address.";
    case "signup_disabled":
      return "New accounts are turned off right now.";
    default:
      return "The account could not be created. Please try again.";
  }
}

/** For the emails that confirm an account or reset a password. */
export function authEmailErrorMessage(error?: { code?: string } | null) {
  switch (error?.code) {
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many attempts. Wait a while, then try again.";
    case "email_address_not_authorized":
      return "This project can't send email to that address yet.";
    default:
      return "The email could not be sent. Please try again.";
  }
}

export function newPasswordErrorMessage(
  error?: { code?: string; message: string } | null,
) {
  switch (error?.code) {
    case "weak_password":
      return error.message;
    case "same_password":
      return "Choose a password that is different from your old one.";
    case "reauthentication_needed":
    case "session_expired":
    case "session_not_found":
      return "Your link has expired. Ask for a new one on the sign-in page.";
    default:
      return "The password could not be changed. Please try again.";
  }
}

/** The page that handles a Supabase email link, or null for any other URL fragment. */
export function authRedirectPath(hash: string) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (!params.has("access_token") && !params.has("error_code")) {
    return null;
  }
  return params.get("type") === "recovery" ? "/reset-password" : "/account";
}

export function isFailedAuthRedirectHash(hash: string) {
  return new URLSearchParams(hash.replace(/^#/, "")).has("error_code");
}
