"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["/owner", "Overview"],
  ["/owner/bookings", "Bookings"],
  ["/owner/services", "Services"],
  ["/owner/team", "Team"],
  ["/owner/hours", "Opening hours"],
] as const;

export function OwnerNav() {
  return <OwnerLinks pathname={usePathname()} />;
}

/** Also used as the fallback while the current page is not known yet. */
export function OwnerLinks({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="Business workspace"
      className="border-b border-zinc-200 bg-white px-4 sm:px-6 dark:border-zinc-800 dark:bg-zinc-950"
    >
      <ul className="mx-auto flex max-w-3xl flex-wrap gap-x-5 gap-y-1 py-2 text-sm">
        {links.map(([href, label]) => {
          const current =
            pathname === href || (href !== "/owner" && pathname.startsWith(`${href}/`));
          return (
            <li key={href}>
              <Link
                aria-current={current ? "page" : undefined}
                className="inline-block py-1 underline-offset-4 hover:underline aria-[current]:font-semibold aria-[current]:underline"
                href={href}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
