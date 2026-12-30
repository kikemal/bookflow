import { AuthPage } from "../auth-page";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthPage
      title="Forgot password"
      intro="Enter your email and we will send you a link to set a new password."
    >
      <ForgotPasswordForm />
    </AuthPage>
  );
}
