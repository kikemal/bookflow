import type { ReactNode } from "react";

export const inputClass =
  "mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";
export const cardClass =
  "rounded-2xl border border-zinc-200 bg-white p-5 text-sm dark:border-zinc-800 dark:bg-zinc-950";
export const buttonClass =
  "rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-50 dark:text-zinc-950";
export const secondaryButtonClass =
  "rounded-lg border border-zinc-300 px-4 py-2 text-sm disabled:opacity-60 dark:border-zinc-700";

export function OwnerPageShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 justify-center bg-zinc-50 px-4 py-10 sm:px-6 dark:bg-black">
      <main className="w-full max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          {title}
        </h1>
        <div className="mt-6 space-y-6">{children}</div>
      </main>
    </div>
  );
}

/**
 * A `ref` for content that replaces the control the user just pressed. It moves focus
 * there, so keyboard and screen reader users don't lose their place.
 */
export function focusOnMount(node: HTMLElement | null) {
  node?.focus();
}

export function Loading({ label }: { label: string }) {
  return (
    <p className="text-sm text-zinc-600 dark:text-zinc-400" role="status">
      {label}
    </p>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? (
    <p className="text-sm text-red-700 dark:text-red-400" role="alert">
      {children}
    </p>
  ) : null;
}

export function SuccessText({ children }: { children: ReactNode }) {
  return children ? (
    <p className="text-sm text-green-800 dark:text-green-400" role="status">
      {children}
    </p>
  ) : null;
}
