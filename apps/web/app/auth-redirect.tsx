"use client";

import { useEffect } from "react";
import { authRedirectPath } from "@/lib/account";

/**
 * Supabase falls back to the site root when the page we asked for is not an allowed
 * redirect URL. Forward the result to the page that handles it.
 */
export function AuthRedirect() {
  useEffect(() => {
    const path = authRedirectPath(window.location.hash);
    if (path) {
      window.location.replace(`${path}${window.location.hash}`);
    }
  }, []);
  return null;
}
