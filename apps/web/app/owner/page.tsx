import { OwnerDashboard } from "./owner-dashboard";
import { OwnerPageShell } from "./ui";

export const metadata = { title: "Overview" };

export default function OwnerPage() {
  return (
    <OwnerPageShell title="Overview">
      <OwnerDashboard />
    </OwnerPageShell>
  );
}
