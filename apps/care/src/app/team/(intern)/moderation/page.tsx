import { requireStaff } from "@/server/auth";
import { shopAdmin } from "@/server/shop-client";
import { moderate } from "@/server/team-actions";

export const metadata = { title: "Moderation" };

interface Pending {
  reviews: { id: number; productId: string; rating: number; title: string; text: string; authorDisplay: string; verifiedPurchase: boolean }[];
  questions: { id: number; productId: string; question: string }[];
}

/** Reviews and questions are published only after moderation. Health questions get a pharmacist's answer. */
export default async function Moderation() {
  await requireStaff("moderation");
  const data = await shopAdmin<Pending>("moderation.list", {});
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Moderation</h1>
      <section>
        <h2 className="mb-2 text-lg font-bold">Reviews ({data.reviews.length})</h2>
        <ul className="space-y-3">
          {data.reviews.map((r) => (
            <li key={r.id} className="card p-4">
              <p className="font-bold">
                {r.rating}/5 – {r.title} ({r.productId}) – {r.authorDisplay}
                {r.verifiedPurchase ? " – verifizierter Kauf" : ""}
              </p>
              <p>{r.text}</p>
              <div className="mt-2 flex gap-2">
                {(["approved", "rejected"] as const).map((dec) => (
                  <form key={dec} action={moderate}>
                    <input type="hidden" name="kind" value="review" />
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="decision" value={dec} />
                    <button className={dec === "approved" ? "btn btn-primary" : "btn btn-secondary"}>{dec === "approved" ? "Freigeben" : "Ablehnen"}</button>
                  </form>
                ))}
              </div>
            </li>
          ))}
          {data.reviews.length === 0 && <li>No open reviews.</li>}
        </ul>
      </section>
      <section>
        <h2 className="mb-2 text-lg font-bold">Questions ({data.questions.length})</h2>
        <ul className="space-y-3">
          {data.questions.map((q) => (
            <li key={q.id} className="card p-4">
              <p className="font-bold">
                {q.question} ({q.productId})
              </p>
              <form action={moderate} className="mt-2 space-y-2">
                <input type="hidden" name="kind" value="question" />
                <input type="hidden" name="id" value={q.id} />
                <input type="hidden" name="decision" value="approved" />
                <label className="label" htmlFor={`a-${q.id}`}>
                  Answer (published with your name)
                </label>
                <textarea id={`a-${q.id}`} name="answer" className="field" required />
                <button className="btn btn-primary">Answer and approve</button>
              </form>
              <form action={moderate} className="mt-2">
                <input type="hidden" name="kind" value="question" />
                <input type="hidden" name="id" value={q.id} />
                <input type="hidden" name="decision" value="rejected" />
                <button className="btn btn-ghost">Reject</button>
              </form>
            </li>
          ))}
          {data.questions.length === 0 && <li>No open questions.</li>}
        </ul>
      </section>
    </div>
  );
}
