import { OwnerPageShell } from "../ui";
import { WeeklyHoursForm } from "../weekly-hours-form";

export const metadata = { title: "Opening hours" };

export default function OwnerHoursPage() {
  return (
    <OwnerPageShell title="Opening hours">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Times are in your business timezone. A confirmed job must fit inside these hours
        and the assigned cleaner&apos;s working hours.
      </p>
      <WeeklyHoursForm
        path="/business-hours"
        title="Weekly opening hours"
        openLabel="open"
      />
    </OwnerPageShell>
  );
}
