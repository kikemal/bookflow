"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest, errorMessage } from "./api";
import { getAccessToken } from "./supabase/client";

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
};

/** Calls the API as the signed-in user. */
export async function authorizedRequest<T>(path: string, options: RequestOptions = {}) {
  const token = await getAccessToken();
  if (!token) {
    throw new Error("Sign in to use this page.");
  }
  return apiRequest<T>(`/api/v1${path}`, { ...options, token });
}

/** Loads data for a page. State is cleared when the page is hidden. */
export function useApiData<T>(path: string) {
  const [state, setState] = useState<{ data: T | null; error: string }>({
    data: null,
    error: "",
  });

  useEffect(() => {
    let cancelled = false;
    authorizedRequest<T>(path)
      .then((data) => {
        if (!cancelled) setState({ data, error: "" });
      })
      .catch((caught: unknown) => {
        if (!cancelled) setState({ data: null, error: errorMessage(caught) });
      });
    return () => {
      cancelled = true;
      setState({ data: null, error: "" });
    };
  }, [path]);

  const setData = useCallback((data: T) => setState({ data, error: "" }), []);
  return { ...state, setData };
}
