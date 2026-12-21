import type { ReactNode } from "react";
import { SiteChrome } from "@pharmacy/ui/Chrome";
import { fetchChrome } from "@/server/shop-client";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <SiteChrome data={await fetchChrome()} sensitivePage>
      {children}
    </SiteChrome>
  );
}
