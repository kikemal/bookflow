import { Suspense } from "react";
import { Loading, OwnerPageShell } from "../../ui";
import { CleanerPanel } from "./cleaner-panel";

async function Loader({ params }: { params: Promise<{ cleanerId: string }> }) {
  const { cleanerId } = await params;
  return <CleanerPanel cleanerId={cleanerId} />;
}

export const metadata = { title: "Cleaner" };

export default function OwnerCleanerPage({
  params,
}: {
  params: Promise<{ cleanerId: string }>;
}) {
  return (
    <OwnerPageShell title="Cleaner">
      <Suspense fallback={<Loading label="Loading cleaner..." />}>
        <Loader params={params} />
      </Suspense>
    </OwnerPageShell>
  );
}
