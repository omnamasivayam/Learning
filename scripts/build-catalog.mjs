// Builds the catalog that index.html reads, from explainers/*.html and videos/*.(mp4|webm|mov|m4v).
//   - A video named like an explainer (videos/x.mp4 next to explainers/x.html) is linked to it.
//   - Optional videos/x.json sidecar: {"title": "...", "description": "...", "tags": ["..."]}.
//   - library.json holds edited titles, descriptions and tags, keyed by file path. It wins over the files' own text.
// Run directly (GitHub Actions does on every push) to write catalog.json: node scripts/build-catalog.mjs
// scripts/serve.mjs imports buildCatalog() to build it fresh on every request.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const HTML_RE = /\.html?$/i;
export const VIDEO_RE = /\.(mp4|webm|mov|m4v)$/i;
export const OVERRIDES = "library.json";

const stem = (f) => f.replace(/\.[^.]+$/, "");
const pretty = (f) => stem(f).replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
   .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, " ").trim();

function meta(html, name) {
  // matches <meta name="x" content="..."> in either attribute order
  const a = new RegExp(`<meta[^>]*name=["']${name}["'][^>]*content=["']([^"']*)["']`, "i").exec(html);
  const b = new RegExp(`<meta[^>]*content=["']([^"']*)["'][^>]*name=["']${name}["']`, "i").exec(html);
  return a ? decode(a[1]) : b ? decode(b[1]) : "";
}

function updated(root, file) {
  try {
    const d = execFileSync("git", ["log", "-1", "--format=%cI", "--", file], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (d) return d;
  } catch {}
  return statSync(file).mtime.toISOString();
}

export function readOverrides(root = ROOT) {
  try {
    const o = JSON.parse(readFileSync(join(root, OVERRIDES), "utf8"));
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch { return {}; }
}

function applyOverride(item, o) {
  if (!o || typeof o !== "object") return;
  if (typeof o.title === "string" && o.title.trim()) item.title = o.title.trim();
  if (typeof o.description === "string") item.description = o.description.trim();
  if (Array.isArray(o.tags)) item.tags = o.tags.map((t) => String(t).trim()).filter(Boolean);
  item.edited = true;
}

export function buildCatalog(root = ROOT) {
  const list = (d, re) => (existsSync(join(root, d)) ? readdirSync(join(root, d)).filter((f) => re.test(f)) : []);
  const overrides = readOverrides(root);

  const explainers = list("explainers", HTML_RE).map((f) => {
    const path = join(root, "explainers", f);
    const html = readFileSync(path, "utf8");
    const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || "") || pretty(f);
    const description = meta(html, "description") || meta(html, "claude:search");
    const tags = (meta(html, "keywords") || "").split(",").map((t) => t.trim()).filter(Boolean);
    const item = { kind: "explainer", file: "explainers/" + f, title, description, tags, size: statSync(path).size, updated: updated(root, path) };
    applyOverride(item, overrides[item.file]);
    return item;
  });

  const byStem = new Map(explainers.map((e) => [stem(e.file.split("/").pop()).toLowerCase(), e]));

  const videos = list("videos", VIDEO_RE).map((f) => {
    const path = join(root, "videos", f);
    const side = join(root, "videos", stem(f) + ".json");
    let extra = {};
    if (existsSync(side)) try { extra = JSON.parse(readFileSync(side, "utf8")); } catch {}
    const pair = byStem.get(stem(f).toLowerCase());
    const item = {
      kind: "video", file: "videos/" + f,
      title: extra.title || (pair ? pair.title : pretty(f)),
      description: extra.description || (pair ? pair.description : ""),
      tags: Array.isArray(extra.tags) ? extra.tags : pair ? pair.tags : [],
      size: statSync(path).size, updated: updated(root, path),
    };
    if (pair) { pair.video = item.file; item.explainer = pair.file; }
    applyOverride(item, overrides[item.file]);
    return item;
  });

  const items = [...explainers, ...videos].sort((a, b) => b.updated.localeCompare(a.updated));
  return {
    generated: new Date().toISOString(),
    repo: process.env.GITHUB_REPOSITORY || "",
    branch: process.env.GITHUB_REF_NAME || "main",
    items,
    overrides,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const c = buildCatalog();
  writeFileSync(join(ROOT, "catalog.json"), JSON.stringify(c, null, 2));
  const v = c.items.filter((i) => i.kind === "video").length, e = c.items.length - v;
  const n = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
  console.log(`catalog.json: ${n(e, "explainer")}, ${n(v, "video")}`);
}
