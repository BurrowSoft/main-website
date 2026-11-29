import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for /admin (node, no browser): the contract, the client, sign-in, the middleware and the card.
// JSX: React's automatic runtime (Next's tsconfig says "preserve", which a test run can't use).
// next-intl is inlined: its ESM build imports "next/server" without an extension, which Node can't resolve alone.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    server: { deps: { inline: ["next-intl"] } },
  },
});
