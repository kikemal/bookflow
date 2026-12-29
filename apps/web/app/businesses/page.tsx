import { BusinessList } from "./business-list";

export default function BusinessesPage() {
  return (
    <div className="flex flex-1 justify-center bg-zinc-50 px-6 py-16 dark:bg-black">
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
