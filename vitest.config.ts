import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for /admin (node, no browser): the contract, the client, sign-in, the middleware and the card.
export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { environment: "node", include: ["src/**/*.test.ts", "src/**/*.test.tsx"] },
});
