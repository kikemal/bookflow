import Link from "next/link";
import type { ReactNode } from "react";
import { OwnerGate } from "./owner-gate";

const links = [
  ["/owner", "Services"],
  ["/owner/bookings", "Bookings"],
  ["/owner/team", "Team"],
  ["/owner/hours", "Opening hours"],
] as const;

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <nav
        aria-label="Owner"
        className="border-b border-zinc-200 bg-white px-4 sm:px-6 dark:border-zinc-800 dark:bg-zinc-950"
      >
        <ul className="mx-auto flex max-w-3xl flex-wrap gap-x-5 gap-y-1 py-3 text-sm">
          {links.map(([href, label]) => (
            <li key={href}>
              <Link className="underline-offset-4 hover:underline" href={href}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <OwnerGate>{children}</OwnerGate>
    </div>
  );
}
