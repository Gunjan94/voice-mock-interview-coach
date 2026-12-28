import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vitest/config";

/** Production only: Vite's dev server needs inline scripts, so the policy is not applied there. */
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'";
const cspMeta: Plugin = {
  name: "csp-meta",
  apply: "build",
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" }],
};

export default defineConfig({
  base: "./",
  plugins: [react(), cspMeta],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
