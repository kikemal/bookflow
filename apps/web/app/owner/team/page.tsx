import { OwnerPageShell } from "../ui";
import { TeamPanel } from "./team-panel";

export default function OwnerTeamPage() {
  return (
    <OwnerPageShell title="Team">
      <TeamPanel />
    </OwnerPageShell>
  );
}
