import type { ReactNode } from "react";
import { brandName } from "@pharmacy/core";

export const metadata = { title: "Back Office", robots: { index: false, follow: false } };

export default function TeamRoot({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="bg-primary-900 text-white">
        <div className="container-page flex min-h-[52px] items-center justify-between">
          <p className="font-bold">{brandName()} · Back Office</p>
          <p className="badge bg-warn-bg text-warn">Internal area – every access is logged</p>
        </div>
      </header>
      <main id="main" className="container-page py-6">
        {children}
      </main>
    </>
  );
}
