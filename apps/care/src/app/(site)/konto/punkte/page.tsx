import { requireCustomer } from "@/server/auth";

export const metadata = { title: "Points" };

export default async function Points() {
  const c = await requireCustomer("/konto/punkte");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Points</h1>
      <p className="card p-4 text-lg">
        Your points balance: <strong>{c.points}</strong>
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>You collect one point per euro of order value.</li>
        <li>Redeem points at checkout; one point is one cent.</li>
      </ul>
    </div>
  );
}
