import { Suspense } from "react";
import { Loading, OwnerPageShell } from "../ui";
import { BookingQueue } from "./booking-queue";

export const metadata = { title: "Bookings" };

export default function OwnerBookingsPage() {
  return (
    <OwnerPageShell title="Bookings">
      <Suspense fallback={<Loading label="Loading bookings..." />}>
        <BookingQueue />
      </Suspense>
    </OwnerPageShell>
  );
}
