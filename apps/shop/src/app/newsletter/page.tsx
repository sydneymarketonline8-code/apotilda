import type { Metadata } from "next";
import { TextPage } from "@/components/TextPage";

export const metadata: Metadata = { title: "Newsletter", alternates: { canonical: "/newsletter" } };

const MESSAGES: Record<string, { text: string; role: "status" | "alert" }> = {
  sent: { text: "Almost done: please confirm your subscription using the link in the e-mail we sent you.", role: "status" },
  invalid: { text: "Please enter a valid e-mail address.", role: "alert" },
  limit: { text: "Too many attempts. Please try again in a minute.", role: "alert" },
  confirmed: { text: "Thank you. Your subscription is confirmed.", role: "status" },
  expired: { text: "This confirmation link is invalid or has already been used.", role: "alert" },
};

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const msg = status ? MESSAGES[status] : undefined;
  return (
    <TextPage title="Newsletter" intro={<p>Offers and new arrivals – at most once a week. Unsubscribe at any time using the link in every e-mail.</p>}>
      {msg && (
        <p role={msg.role} className={msg.role === "alert" ? "card border-danger bg-danger-bg p-3 text-danger" : "card p-3"}>
          {msg.text}
        </p>
      )}
      <form action="/api/newsletter" method="post" className="mt-4 flex max-w-lg flex-col gap-2 sm:flex-row sm:items-end">
        <label className="label grow">
          E-mail address
          <input name="email" type="email" autoComplete="email" required className="field" />
        </label>
        <button className="btn btn-primary">Subscribe</button>
      </form>
      <p className="hint mt-2">We use your address only for the newsletter (double opt-in). The newsletter contains no details of your orders. See the <a href="/datenschutz">privacy policy</a>.</p>
    </TextPage>
  );
}
