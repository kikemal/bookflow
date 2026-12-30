import { Suspense } from "react";
import { Loading, OwnerPageShell } from "../../ui";
import { OwnerBookingPanel } from "./owner-booking-panel";

async function Loader({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  return <OwnerBookingPanel bookingId={bookingId} />;
}

export const metadata = { title: "Booking details" };

export default function OwnerBookingPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  return (
    <OwnerPageShell title="Booking details">
      <Suspense fallback={<Loading label="Loading booking..." />}>
        <Loader params={params} />
      </Suspense>
    </OwnerPageShell>
  );
}
