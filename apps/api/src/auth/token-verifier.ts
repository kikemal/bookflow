import { createClient } from "@supabase/supabase-js";
import { AppError } from "../errors.js";

export type AuthUser = {
  id: string;
  email?: string;
  /** True only when the auth provider has confirmed the email address. */
  emailVerified?: boolean;
};

export type TokenVerifier = {
  verifyAccessToken(token: string): Promise<AuthUser>;
};

export function createSupabaseTokenVerifier(): TokenVerifier {
  return {
    async verifyAccessToken(token: string): Promise<AuthUser> {
      const url = process.env.SUPABASE_URL;
      const anonKey = process.env.SUPABASE_ANON_KEY;

      if (!url || !anonKey || url.includes("your-project")) {
        throw new AppError(
          503,
          "AUTH_NOT_CONFIGURED",
          "Authentication is not configured on the server.",
        );
      }

      const supabase = createClient(url, anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });

      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user) {
        throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
      }

      return {
        id: data.user.id,
        email: data.user.email,
        emailVerified: Boolean(data.user.email_confirmed_at),
      };
    },
  };
}
