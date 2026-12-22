import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { brandName, getConfig } from "@pharmacy/core";
import { gatePassword } from "@pharmacy/core/access-gate";
import { SiteChrome } from "@pharmacy/ui/Chrome";
import { getChromeData } from "@/server/chrome";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const cfg = getConfig();
  const brand = brandName(cfg);
  return {
    metadataBase: new URL(cfg.SHOP_URL),
    // Gated means private: a page behind the gate must not be indexed even if a
    // crawler is handed the password or a page escapes the gate (D56).
    ...(gatePassword(process.env) ? { robots: { index: false, follow: false } } : {}),
    title: { default: `${brand} – Online Shop`, template: `%s | ${brand}` },
    description: "Shop online: a wide range, fair prices and fast delivery.",
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#232e78" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const data = await getChromeData();
  return (
    <html lang="en">
      <body>
        <SiteChrome data={data}>{children}</SiteChrome>
      </body>
    </html>
  );
}
