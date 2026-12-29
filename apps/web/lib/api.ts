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
