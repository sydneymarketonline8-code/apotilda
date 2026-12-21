import next from "eslint-config-next";
import tseslint from "typescript-eslint";

const config = [
  { ignores: ["**/.next/**", "**/node_modules/**", "**/.data/**", "**/drizzle/**", "playwright-report/**", "test-results/**", "**/next-env.d.ts"] },
  ...next.map((c) => ({ ...c, settings: { ...(c.settings ?? {}), next: { rootDir: ["apps/shop/", "apps/care/"] } } })),
  ...tseslint.configs.recommended,
  {
    rules: {
      "@next/next/no-html-link-for-pages": "off", // cross-zone links must be plain <a> (multi-zone)
      "@next/next/no-location-assign-relative-destination": "off", // full navigation is intended after login/checkout (new session cookie, other zone)
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
];

export default config;
