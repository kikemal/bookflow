"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type MeResponse = {
  user: { id: string; email: string | null };
  membership: {
    role: string;
    businessId: string | null;
    cleanerId: string | null;
    customerId: string | null;
  };
};

export function AccountPanel() {
  const [status, setStatus] = useState("Loading account...");
  const [me, setMe] = useState<MeResponse | null>(null);

  useEffect(() => {
    async function load() {
      const supabase = createBrowserSupabaseClient();
      if (!supabase) {
        setStatus("Supabase Auth is not configured yet.");
        return;
      }

      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setStatus("You are not signed in.");
        return;
      }

      const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
      const response = await fetch(`${apiUrl}/api/v1/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        setStatus("The API could not resolve this account.");
        return;
      }

      setMe((await response.json()) as MeResponse);
      setStatus("Signed in.");
    }

    void load();
  }, []);

  return (
    <div className="mt-4 space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
      <p role="status">{status}</p>
      {me ? (
        <dl className="space-y-2">
          <div>
            <dt className="font-medium text-zinc-950 dark:text-zinc-50">Email</dt>
            <dd>{me.user.email ?? "No email on this account"}</dd>
          </div>
          <div>
            <dt className="font-medium text-zinc-950 dark:text-zinc-50">Role</dt>
            <dd>{me.membership.role}</dd>
          </div>
          <div>
            <dt className="font-medium text-zinc-950 dark:text-zinc-50">Business</dt>
            <dd>{me.membership.businessId ?? "None"}</dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}
