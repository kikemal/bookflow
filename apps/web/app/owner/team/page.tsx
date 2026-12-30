import { OwnerPageShell } from "../ui";
import { TeamPanel } from "./team-panel";

export const metadata = { title: "Team" };

export default function OwnerTeamPage() {
  return (
    <OwnerPageShell title="Team">
      <TeamPanel />
    </OwnerPageShell>
  );
}
