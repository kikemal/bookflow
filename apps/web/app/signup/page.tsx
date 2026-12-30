import { AuthPage } from "../auth-page";
import { SignupForm } from "./signup-form";

export const metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <AuthPage
      title="Create account"
      intro="One account works for customers, cleaners, and business owners. Cleaners should use the email their business added."
    >
      <SignupForm />
    </AuthPage>
  );
}
