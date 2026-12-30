import { AuthPage } from "../auth-page";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthPage
      title="Sign in"
      intro="Customers, cleaners, and business owners all sign in here."
    >
      <LoginForm />
    </AuthPage>
  );
}
