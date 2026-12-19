// Block A2 spike only: HTTPS dev server on the LAN for spikes/webrtc.html.
// Run from the repo root: npx vite --config spikes/vite.spike.config.ts
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig({
  root: repoRoot,
  configFile: false,
  optimizeDeps: { noDiscovery: true, entries: [] },
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    https: {
      cert: readFileSync(`${repoRoot}certs/cert.pem`),
      key: readFileSync(`${repoRoot}certs/key.pem`),
    },
    proxy: {
      "/spike-ws": {
        target: "ws://127.0.0.1:8765",
        ws: true,
        rewrite: (path) => path.replace(/^\/spike-ws/, ""),
      },
    },
  },
});
