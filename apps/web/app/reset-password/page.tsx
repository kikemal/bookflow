import { AuthPage } from "../auth-page";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata = { title: "Set a new password" };

export default function ResetPasswordPage() {
  return (
    <AuthPage
      title="Set a new password"
      intro="Open this page from the link in your password email."
    >
      <ResetPasswordForm />
    </AuthPage>
  );
}
