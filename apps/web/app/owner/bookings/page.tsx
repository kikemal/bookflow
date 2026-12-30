import { OwnerPageShell } from "../ui";
import { BookingQueue } from "./booking-queue";

export default function OwnerBookingsPage() {
  return (
    <OwnerPageShell title="Bookings">
      <BookingQueue />
    </OwnerPageShell>
  );
}
