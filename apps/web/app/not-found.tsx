import Link from "next/link";
import { buttonClass, OwnerPageShell } from "./owner/ui";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <OwnerPageShell title="Page not found">
      <p className="text-sm">This page does not exist, or it has moved.</p>
      <p>
        <Link className={buttonClass} href="/">
          Go to the home page
        </Link>
      </p>
    </OwnerPageShell>
  );
}
