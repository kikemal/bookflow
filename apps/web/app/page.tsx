import Link from "next/link";
import { AuthRedirect } from "./auth-redirect";
import { buttonClass } from "./owner/ui";

const links = [
  ["/signup", "Create account"],
  ["/login", "Sign in"],
  ["/account", "My account"],
  ["/bookings/guest", "Guest booking"],
  ["/owner", "Business workspace"],
] as const;

export default function Home() {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-10 sm:px-6 sm:py-16 dark:bg-black">
      <AuthRedirect />
      <main className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          BookFlow
        </h1>
        <p className="mt-4 text-base leading-7 text-zinc-600 dark:text-zinc-400">
          Book a home service, or run your own service business. BookFlow is a portfolio
          demo.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link className={buttonClass} href="/businesses">
            Browse businesses
          </Link>
          {links.map(([href, label]) => (
            <Link
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"
              href={href}
              key={href}
            >
              {label}
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
