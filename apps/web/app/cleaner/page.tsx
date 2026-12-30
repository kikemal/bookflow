import { OwnerPageShell } from "../owner/ui";
import { CleanerJobs } from "./cleaner-jobs";

export const metadata = { title: "My jobs" };

export default function CleanerPage() {
  return (
    <OwnerPageShell title="My jobs">
      <CleanerJobs />
    </OwnerPageShell>
  );
}
