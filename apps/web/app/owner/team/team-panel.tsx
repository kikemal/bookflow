"use client";

import Link from "next/link";
import { useOwnerData, type Cleaner } from "@/lib/owner";
import { cardClass, ErrorText, Loading } from "../ui";
import { CleanerForm } from "./cleaner-form";

export function TeamPanel() {
  const { data, error, setData } = useOwnerData<{ cleaners: Cleaner[] }>("/cleaners");

  if (!data) {
    return error ? <ErrorText>{error}</ErrorText> : <Loading label="Loading team..." />;
  }

  return (
    <>
      {data.cleaners.length ? (
        <ul className="space-y-3">
          {data.cleaners.map((cleaner) => (
            <li className={cardClass} key={cleaner.id}>
              <Link
                className="text-base font-medium underline"
                href={`/owner/team/${cleaner.id}`}
              >
                {cleaner.fullName}
              </Link>
              <p className="mt-1 break-words text-zinc-600 dark:text-zinc-400">
                {cleaner.phone}
                {cleaner.email ? ` · ${cleaner.email}` : ""}
              </p>
              <p className="mt-1">
                {!cleaner.isActive
                  ? "Deactivated"
                  : cleaner.hasLogin
                    ? "Active · Account linked"
                    : "Active · No account linked"}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">No cleaners yet. Add your first one below.</p>
      )}
      <CleanerForm
        onSaved={(cleaner) => setData({ cleaners: [cleaner, ...data.cleaners] })}
      />
    </>
  );
}
