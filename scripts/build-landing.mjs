// Builds the static landing page into dist-landing: bundle, prerender to HTML, then add the SEO files.
import { build } from "vite";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const out = path.resolve("dist-landing"), tmp = path.resolve("dist-prerender");
// Vercel sets this to the project's production domain. Set SITE_URL to override it.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = (process.env.SITE_URL ?? (host ? `https://${host}` : "https://pc-election.vercel.app")).replace(/\/$/, "");

await build({ mode: "landing" });
await build({ mode: "landing", logLevel: "warn", publicDir: false, build: { ssr: "src/landing/prerender.tsx", outDir: tmp, emptyOutDir: true, rollupOptions: { input: "src/landing/prerender.tsx" } } });

const { html } = await import(pathToFileURL(path.join(tmp, "prerender.js")).href);
const fonts = readdirSync(path.join(out, "assets")).filter((f) => /^archivo-latin-standard-normal.*\.woff2$/.test(f));
const page = readFileSync(path.join(out, "landing.html"), "utf8")
  .replaceAll("https://site.invalid", site)
  .replace("</title>", () => `</title>\n    ${fonts.map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/${f}" />`).join("\n    ")}`)
  .replace('<div id="root"></div>', () => `<div id="root">${html()}</div>`);
if (!page.includes("<h1")) throw new Error("Prerendering produced an empty page.");
writeFileSync(path.join(out, "index.html"), page);
writeFileSync(path.join(out, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`);
writeFileSync(path.join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site}/</loc></url></urlset>\n`);
rmSync(path.join(out, "landing.html"));
rmSync(tmp, { recursive: true });
console.log(`Landing page ready for ${site}: ${(page.length / 1024).toFixed(0)} kB of HTML`);
