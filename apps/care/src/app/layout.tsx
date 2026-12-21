import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { brandName, getConfig } from "@pharmacy/core";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const brand = brandName(getConfig());
  // Health-data pages are never indexed.
  return { title: { default: brand, template: `%s | ${brand}` }, robots: { index: false, follow: false } };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#232e78" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
