import Link from "next/link";
import type { ComponentProps } from "react";
import { zoneOf } from "@pharmacy/core/zones";

/**
 * next/link inside the current app, a plain <a> (full navigation) across the
 * shop/care boundary. NEXT_PUBLIC_ZONE is set in each app's next.config.
 */
export default function ZoneLink({ href, prefetch, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  if (zoneOf(href) === process.env.NEXT_PUBLIC_ZONE) return <Link href={href} prefetch={prefetch} {...rest} />;
  return <a href={href} {...(rest as ComponentProps<"a">)} />;
}
