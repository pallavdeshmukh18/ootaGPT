import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { existsSync, readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
// Read only PORT, without loading backend secrets or changing Vite's NODE_ENV.
function portFromFile(url: URL) {
  const path = fileURLToPath(url);
  if (!existsSync(path)) return undefined;
  return readFileSync(path, "utf8").match(
    /^\s*(?:export\s+)?PORT\s*=\s*["']?(\d+)["']?\s*(?:#.*)?$/m,
  )?.[1];
}
export default defineConfig(() => {
  const port =
    process.env.PORT ||
    portFromFile(new URL("../.env", import.meta.url)) ||
    portFromFile(new URL("../backend/.env", import.meta.url)) ||
    "5000";
  return {
    plugins: [react()],
    server: {
      proxy: process.env.VERCEL
        ? undefined
        : {
            "/api": { target: `http://127.0.0.1:${port}`, changeOrigin: true },
          },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            charts: ["recharts"],
            react: ["react", "react-dom", "react-router-dom"],
          },
        },
      },
    },
  };
});
