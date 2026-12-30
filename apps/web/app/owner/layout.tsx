import { Suspense, type ReactNode } from "react";
import { OwnerGate } from "./owner-gate";
import { OwnerLinks, OwnerNav } from "./owner-nav";

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <Suspense fallback={<OwnerLinks pathname="" />}>
        <OwnerNav />
      </Suspense>
      <OwnerGate>{children}</OwnerGate>
    </div>
  );
}
