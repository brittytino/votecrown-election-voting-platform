import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "node:path";

const { VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: slug, REPO_URL } = process.env;
const repo = REPO_URL ?? (owner && slug ? `https://github.com/${owner}/${slug}` : "https://github.com/brittytino/votecrown-election-voting-platform");

// `npm run build` makes the full app that the self-hosted server serves.
// `npm run build:landing` makes the marketing page only (used by Vercel). See scripts/build-landing.mjs.
export default defineConfig(({ mode }) => {
  const landing = mode === "landing";
  return {
    plugins: [react()],
    define: { __REPO__: JSON.stringify(repo) },
    resolve: { alias: { "@shared": path.resolve(__dirname, "shared"), "@": path.resolve(__dirname, "src") } },
    server: { host: true, port: 8080, open: landing ? "/landing.html" : false, proxy: landing ? undefined : { "/api": "http://localhost:3000", "/uploads": "http://localhost:3000" } },
    build: { outDir: landing ? "dist-landing" : "dist", chunkSizeWarningLimit: 1100, rollupOptions: landing ? { input: "landing.html" } : {} },
  };
});
