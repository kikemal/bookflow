export function getApiUrl() {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${getApiUrl()}${path}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Request failed");
  }
  return (await response.json()) as T;
}

type ApiErrorBody = {
  error?: { message?: string; details?: { path?: string; message?: string }[] };
};

export async function apiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    token?: string | null;
  } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${getApiUrl()}${path}`, {
      method: options.method ?? "GET",
      cache: "no-store",
      headers: {
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new Error("Could not reach the server. Please try again.");
  }

  const body = (await response.json().catch(() => ({}))) as T & ApiErrorBody;
  if (!response.ok) {
    const details = (body.error?.details ?? [])
      .filter((detail) => detail.message)
      .map((detail) =>
        detail.path ? `${detail.path}: ${detail.message}` : detail.message,
      );
    throw new Error(
      [
        body.error?.message ?? "Something went wrong. Please try again.",
        ...details,
      ].join(" "),
    );
  }
  return body;
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}
