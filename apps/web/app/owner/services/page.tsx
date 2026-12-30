import { OwnerPageShell } from "../ui";
import { ServiceManager } from "./service-manager";

export const metadata = { title: "Services" };

export default function OwnerServicesPage() {
  return (
    <OwnerPageShell title="Services">
      <ServiceManager />
    </OwnerPageShell>
  );
}
