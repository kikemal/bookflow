import { OwnerDashboard } from "./owner-dashboard";

export default function OwnerPage() {
  return (
    <div className="flex flex-1 justify-center bg-zinc-50 px-6 py-16 dark:bg-black">
      <main className="w-full max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          Owner services
        </h1>
        <OwnerDashboard />
      </main>
    </div>
  );
}
