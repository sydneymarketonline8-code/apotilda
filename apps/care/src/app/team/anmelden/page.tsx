import { Field, JsonForm } from "@/components/JsonForm";

export const metadata = { title: "Team sign-in" };

export default function TeamLogin() {
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">Team sign-in</h1>
      <div className="card p-6">
        <JsonForm action="/api/care/team/login" redirectTo="/team" submitLabel="Sign in">
          <Field label="Password" name="password" type="password" autoComplete="current-password" required hint="Your personal staff password. It also identifies you as a member of staff, so it must never be shared." />
        </JsonForm>
      </div>
    </div>
  );
}
