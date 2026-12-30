import Link from "next/link";
import { Suspense } from "react";
import { CustomerBookingPanel } from "./customer-booking-panel";

async function Loader({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  return <CustomerBookingPanel bookingId={bookingId} />;
}

export const metadata = { title: "Booking details" };

export default function CustomerBookingPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  return (
    <div className="flex flex-1 justify-center bg-zinc-50 px-4 py-10 sm:px-6 sm:py-16 dark:bg-black">
      <main className="w-full max-w-xl self-start rounded-2xl border border-zinc-200 bg-white p-5 sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
        <Link
          className="text-sm text-zinc-600 underline dark:text-zinc-400"
          href="/account"
        >
          Back to account
        </Link>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          Booking details
        </h1>
        <Suspense
          fallback={
            <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400" role="status">
              Loading booking...
            </p>
          }
        >
          <Loader params={params} />
        </Suspense>
      </main>
    </div>
  );
}
