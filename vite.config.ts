/// <reference types="vitest/config" />
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import tailwindcss from "@tailwindcss/vite";
import { buildServerOptions } from "./vite.server";

const CERT_DIR = "certs";
const { server, needsBasicSsl } = buildServerOptions(
  CERT_DIR,
  { exists: existsSync, read: (path) => readFileSync(path, "utf8") },
  (message) => console.warn(`[mappa] ${message}`),
  // scripts/dev.sh sets MAPPA_HOT_RELOAD=off for the demo (see vite.server.ts).
  { hotReload: process.env.MAPPA_HOT_RELOAD !== "off" },
);

export default defineConfig({
  plugins: [react(), tailwindcss(), ...(needsBasicSsl ? [basicSsl()] : [])],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server,
  // Pre-bundling moves maplibre away from its worker file, so the map worker fails to load in dev.
  optimizeDeps: { exclude: ["maplibre-gl"] },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
});
