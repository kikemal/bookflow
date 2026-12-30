import Link from "next/link";

const links = [
  ["/businesses", "Businesses"],
  ["/bookings/guest", "Guest booking"],
  ["/account", "Account"],
] as const;

export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 bg-white px-4 sm:px-6 dark:border-zinc-800 dark:bg-zinc-950">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3"
      >
        <Link className="font-semibold tracking-tight" href="/">
          BookFlow
        </Link>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {links.map(([href, label]) => (
            <li key={href}>
              <Link
                className="inline-block py-1 underline-offset-4 hover:underline"
                href={href}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
