import type { Metadata } from "next";
import { getConfig } from "@pharmacy/core";
import { Cfg, LawyerNote, TextPage } from "@/components/TextPage";

export const metadata: Metadata = { title: "Accessibility statement", alternates: { canonical: "/barrierefreiheit" } };

/** Accessibility statement (BFSG / EN 301 549 / WCAG 2.2 AA) with feedback channel. */
export default function Page() {
  const c = getConfig();
  return (
    <TextPage title="Accessibility statement">
      <LawyerNote />
      <p>We want everyone to be able to use our shop. The goal is conformance with the German Accessibility Strengthening Act (BFSG) and with WCAG 2.2 at level AA.</p>
      <h2>What we have done</h2>
      <ul>
        <li>Full keyboard operation, a visible focus indicator and a skip link to the content</li>
        <li>Font size of at least 16 pixels, a legible typeface and WCAG AA contrast</li>
        <li>Targets of at least 44 × 44 pixels</li>
        <li>Rotating banners can be paused, and animation is switched off when reduced motion is requested</li>
        <li>Forms with visible labels and error messages people can understand</li>
        <li>Automated checks (axe) on the main page templates with every change</li>
      </ul>
      <h2>Known limitations</h2>
      <ul>
        <li>A manual screen-reader test by people with disabilities is still outstanding before go-live.</li>
      </ul>
      <h2>Feedback and contact</h2>
      <p>
        Have you come across a barrier? Write to us at <Cfg value={c.EMAIL} /> or call us on <Cfg value={c.PHONE} /> ({c.HOTLINE_HOURS}). Every way to reach us is listed under <a href="/kontakt">Contact</a>. We reply within two weeks.
      </p>
      <h2>Market surveillance</h2>
      <p>
        Responsible market surveillance authority: <mark className="todo">[TODO: to be supplied by the operator]</mark>
      </p>
    </TextPage>
  );
}
