// Scans explainers/*.html and videos/*.(mp4|webm|mov|m4v) and writes catalog.json, which index.html reads.
// A video named like an explainer (videos/x.mp4 next to explainers/x.html) is linked to it.
// Optional videos/x.json sidecar: {"title": "...", "description": "...", "tags": ["..."]}.
// Runs in GitHub Actions on every push; run it locally with: node scripts/build-catalog.mjs
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const list = (d, re) => (existsSync(join(root, d)) ? readdirSync(join(root, d)).filter((f) => re.test(f)) : []);
const stem = (f) => f.replace(/\.[^.]+$/, "");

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

const pretty = (f) => stem(f).replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const explainers = list("explainers", /\.html?$/i).map((f) => {
  const path = join(root, "explainers", f);
  const html = readFileSync(path, "utf8");
  const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || "") || pretty(f);
  const description = meta(html, "description") || meta(html, "claude:search");
  const tags = (meta(html, "keywords") || "").split(",").map((t) => t.trim()).filter(Boolean);
  return { kind: "explainer", file: "explainers/" + f, title, description, tags, size: statSync(path).size, updated: updated(path) };
});

const byStem = new Map(explainers.map((e) => [stem(e.file.split("/").pop()).toLowerCase(), e]));

const videos = list("videos", /\.(mp4|webm|mov|m4v)$/i).map((f) => {
  const path = join(root, "videos", f);
  const side = join(root, "videos", stem(f) + ".json");
  let extra = {};
  if (existsSync(side)) try { extra = JSON.parse(readFileSync(side, "utf8")); } catch {}
  const pair = byStem.get(stem(f).toLowerCase());
  const v = {
    kind: "video", file: "videos/" + f,
    title: extra.title || (pair ? pair.title : pretty(f)),
    description: extra.description || (pair ? pair.description : ""),
    tags: Array.isArray(extra.tags) ? extra.tags : pair ? pair.tags : [],
    size: statSync(path).size, updated: updated(path),
  };
  if (pair) { pair.video = v.file; v.explainer = pair.file; }
  return v;
});

const items = [...explainers, ...videos].sort((a, b) => b.updated.localeCompare(a.updated));

const repo = process.env.GITHUB_REPOSITORY || "";
const branch = process.env.GITHUB_REF_NAME || "main";
writeFileSync(join(root, "catalog.json"),
  JSON.stringify({ generated: new Date().toISOString(), repo, branch, items }, null, 2));
const n = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
console.log(`catalog.json: ${n(explainers.length, "explainer")}, ${n(videos.length, "video")}`);
