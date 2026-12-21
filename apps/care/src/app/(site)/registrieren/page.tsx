import type { Metadata } from "next";
import { Field, JsonForm } from "@/components/JsonForm";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/konto";
  return (
    <div className="container-page max-w-xl py-8">
      <h1 className="mb-4 text-2xl font-bold">Create a customer account</h1>
      <div className="card p-6">
        <JsonForm action="/api/care/auth/register" redirectTo={target} submitLabel="Create an account">
          <Field label="First name" name="firstName" autoComplete="given-name" required />
          <Field label="Last name" name="lastName" autoComplete="family-name" required />
          <Field label="E-mail address" name="email" type="email" autoComplete="email" required hint="We will send you a link to confirm your address." />
          <Field label="Password" name="password" type="password" autoComplete="new-password" required hint="At least 10 characters." />
          <label className="flex items-start gap-3">
            <input type="checkbox" name="terms" className="mt-1 h-5 w-5" required />
            <span>
              I accept the{" "}
              <a href="/agb" className="link">
                terms and conditions
              </a>{" "}
              and have read the{" "}
              <a href="/datenschutz" className="link">
                privacy notice
              </a>{" "}
              .
            </span>
          </label>
          <p className="hint">You only receive marketing if you subscribe to the newsletter.</p>
        </JsonForm>
      </div>
    </div>
  );
}
