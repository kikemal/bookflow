import { OwnerPageShell } from "../../owner/ui";
import { BusinessSetup } from "./business-setup";

export const metadata = { title: "Set up your business" };

export default function NewBusinessPage() {
  return (
    <OwnerPageShell title="Set up your business">
      <BusinessSetup />
    </OwnerPageShell>
  );
}
