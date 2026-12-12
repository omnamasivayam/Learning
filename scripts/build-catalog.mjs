// Scans explainers/*.html and writes catalog.json, which index.html reads.
// Runs in GitHub Actions on every push; run it locally with: node scripts/build-catalog.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "explainers");

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
   .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, " ").trim();

function meta(html, name) {
  // matches <meta name="x" content="..."> in either attribute order
  const a = new RegExp(`<meta[^>]*name=["']${name}["'][^>]*content=["']([^"']*)["']`, "i").exec(html);
  const b = new RegExp(`<meta[^>]*content=["']([^"']*)["'][^>]*name=["']${name}["']`, "i").exec(html);
  return a ? decode(a[1]) : b ? decode(b[1]) : "";
}

function updated(file) {
  try {
    const d = execFileSync("git", ["log", "-1", "--format=%cI", "--", file], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (d) return d;
  } catch {}
  return statSync(file).mtime.toISOString();
}

const items = readdirSync(dir)
  .filter((f) => /\.html?$/i.test(f))
  .map((f) => {
    const path = join(dir, f);
    const html = readFileSync(path, "utf8");
    const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || "") ||
      f.replace(/\.html?$/i, "").replace(/[-_]+/g, " ");
    const description = meta(html, "description") || meta(html, "claude:search");
    const tags = (meta(html, "keywords") || "").split(",").map((t) => t.trim()).filter(Boolean);
    return { file: "explainers/" + f, title, description, tags, size: statSync(path).size, updated: updated(path) };
  })
  .sort((a, b) => b.updated.localeCompare(a.updated));

const repo = process.env.GITHUB_REPOSITORY || "";
const branch = process.env.GITHUB_REF_NAME || "main";
writeFileSync(join(root, "catalog.json"),
  JSON.stringify({ generated: new Date().toISOString(), repo, branch, items }, null, 2));
console.log(`catalog.json: ${items.length} explainers`);
