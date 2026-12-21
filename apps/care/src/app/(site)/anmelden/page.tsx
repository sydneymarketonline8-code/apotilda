import type { Metadata } from "next";
import { Field, JsonForm } from "@/components/JsonForm";
import { PasskeyLogin } from "@/components/passkeys";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/konto";
  return (
    <div className="container-page grid gap-8 py-8 md:grid-cols-2">
      <section className="card p-6" aria-labelledby="h-login">
        <h1 id="h-login" className="mb-4 text-2xl font-bold">
          Sign in
        </h1>
        <JsonForm action="/api/care/auth/login" redirectTo={target} submitLabel="Sign in">
          <Field label="E-mail address" name="email" type="email" autoComplete="username" required />
          <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        </JsonForm>
        <div className="mt-6 border-t border-line pt-4">
          <PasskeyLogin next={target} />
        </div>
      </section>
      <section className="card p-6" aria-labelledby="h-new">
        <h2 id="h-new" className="mb-2 text-xl font-bold">
          New here?
        </h2>
        <p className="mb-4">With a customer account you can see your orders, manage your addresses and collect points. You can also order as a guest.</p>
        <a href={`/registrieren?next=${encodeURIComponent(target)}`} className="btn btn-secondary">
          Create an account
        </a>
      </section>
    </div>
  );
}
