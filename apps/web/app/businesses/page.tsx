import { BusinessList } from "./business-list";

export const metadata = { title: "Businesses" };

export default function BusinessesPage() {
  return (
    <div className="flex flex-1 justify-center bg-zinc-50 px-4 py-10 sm:px-6 sm:py-16 dark:bg-black">
      <main className="w-full max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          Businesses
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Browse active cleaning businesses and their public services.
        </p>
        <BusinessList />
      </main>
    </div>
  );
}
