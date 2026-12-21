import type { Metadata } from "next";
import { getConfig } from "@pharmacy/core";
import { Cfg, TextPage } from "@/components/TextPage";
import { helpPages } from "@/server/content";

export const metadata: Metadata = { title: "Help and frequently asked questions", alternates: { canonical: "/hilfe" } };

export default async function Page() {
  const pages = await helpPages();
  const sections = [...new Set(pages.map((p) => p.section))];
  const c = getConfig();
  return (
    <TextPage title="Help and frequently asked questions">
      {sections.map((s) => (
        <section key={s}>
          <h2>{s}</h2>
          <ul>
            {pages
              .filter((p) => p.section === s)
              .map((p) => (
                <li key={p.slug}>
                  <a href={`/hilfe/${p.slug}`}>{p.title}</a>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <h2>Talk to us</h2>
      <p>
        Phone <Cfg value={c.PHONE} /> ({c.HOTLINE_HOURS}), or see <a href="/kontakt">every way to reach us</a>.
      </p>
    </TextPage>
  );
}
