"use client";

import { useEffect } from "react";
import { isAuthRedirectHash } from "@/lib/account";

/**
 * Supabase falls back to the site root when /account is not an allowed redirect URL.
 * Forward the confirmation result to the page that handles it.
 */
export function AuthRedirect() {
  useEffect(() => {
    if (isAuthRedirectHash(window.location.hash)) {
      window.location.replace(`/account${window.location.hash}`);
    }
  }, []);
  return null;
}
