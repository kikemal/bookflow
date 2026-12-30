import { OwnerPageShell } from "../../owner/ui";
import { BusinessSetup } from "./business-setup";

export default function NewBusinessPage() {
  return (
    <OwnerPageShell title="Set up your business">
      <BusinessSetup />
    </OwnerPageShell>
  );
}
