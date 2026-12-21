import "server-only";
import { helpPages, listArticles } from "./content";

/**
 * Site assistant. Answers ONLY from this site's own help pages and articles, and says
 * so when it finds nothing — it never invents an answer. The medical guardrails
 * (emergency numbers, referral on dosage or diagnosis questions) went with the
 * medicines (D43): there is no health content left for it to read. The bundled
 * implementation is rule-based retrieval (no language model). A real model may be
 * plugged in behind the same function later; it must keep the retrieval-only rule.
 */
export interface AssistantAnswer {
  kind: "answer" | "none";
  text: string;
  sources: { title: string; href: string }[];
}

// Stop words in both languages: the site reads in English, while a help page the operator
// writes may still be German (D46).
const STOP = new Set([
  "der", "die", "das", "und", "oder", "ich", "wie", "was", "wo", "ein", "eine", "einen", "mit", "für", "fuer", "bei", "ist", "sind", "kann", "zu", "im", "in", "an", "auf", "mein", "meine", "sie", "es", "wann", "warum", "gibt",
  "the", "and", "for", "you", "your", "are", "can", "does", "how", "what", "when", "where", "why", "with", "from", "that", "this", "have", "has", "will", "about", "into", "over",
]);
const words = (s: string) => s.toLowerCase().split(/[^a-zäöüß0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));

export async function answer(question: string): Promise<AssistantAnswer> {
  const q = words(question);
  if (q.length === 0) return { kind: "none", text: "Please ask your question in a sentence, for example “How long does delivery take?”", sources: [] };
  const docs = [
    ...(await helpPages()).map((p) => ({ title: p.title, href: `/hilfe/${p.slug}`, body: p.body, draft: false })),
    ...(await listArticles()).map((a) => ({ title: a.title, href: `/ratgeber/${a.type}/${a.slug}`, body: a.body, draft: a.status === "draft" })),
  ];
  const scored = docs
    .flatMap((d) => d.body.map((b) => ({ d, b, score: q.filter((w) => `${d.title} ${b.heading} ${b.text}`.toLowerCase().includes(w)).length })))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best) {
    return { kind: "none", text: "I could not find anything about that on our website. Our team will be glad to help you in person.", sources: [{ title: "Contact", href: "/kontakt" }] };
  }
  const extra = scored.filter((x) => x.d.href !== best.d.href).slice(0, 2);
  return {
    kind: "answer",
    text: `${best.b.heading}: ${best.b.text}${best.d.draft ? " (Note: this comes from a draft that has not been reviewed yet.)" : ""}`,
    sources: [best, ...extra].map((x) => ({ title: x.d.title, href: x.d.href })),
  };
}
