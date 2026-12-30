"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { ErrorText } from "../owner/ui";

type Business = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  timezone: string;
  currency: string;
};

export function BusinessList() {
  const [status, setStatus] = useState("Loading businesses...");
  const [error, setError] = useState("");
  const [businesses, setBusinesses] = useState<Business[]>([]);

  useEffect(() => {
    apiGet<{ businesses: Business[] }>("/api/v1/businesses")
      .then((data) => {
        setBusinesses(data.businesses);
        setStatus(data.businesses.length ? "" : "No active businesses yet.");
      })
      .catch(() => {
        setStatus("");
        setError("Businesses could not be loaded. Please try again.");
      });
  }, []);

  return (
    <div className="mt-8 space-y-4">
      {status ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400" role="status">
          {status}
        </p>
      ) : null}
      <ErrorText>{error}</ErrorText>
      <ul className="space-y-3">
        {businesses.map((business) => (
          <li key={business.id}>
            <Link
              className="block rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-600"
              href={`/businesses/${business.slug}`}
            >
              <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
                {business.name}
              </h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                {business.description ?? "No description yet."}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
