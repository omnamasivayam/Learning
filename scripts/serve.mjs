// Local server for the library, with add / edit / delete from the page. Needs only Node.js 18+.
//
//   node scripts/serve.mjs                       http://localhost:8000, only this computer can open it
//   node scripts/serve.mjs --port 9000           another port
//   node scripts/serve.mjs --host 0.0.0.0        colleagues can browse it too; they get no edit buttons
//   node scripts/serve.mjs --host 0.0.0.0 --allow-remote-edits   colleagues can add, edit and delete as well
//
// Changes are written to this folder: explainers/, videos/ and library.json (edited titles, descriptions, tags).
// If the folder is a git clone, commit and push them to publish them on GitHub Pages.
import http from "node:http";
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve, extname, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { ROOT, HTML_RE, VIDEO_RE, OVERRIDES, buildCatalog, readOverrides } from "./build-catalog.mjs";

const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt; };
const PORT = Number(arg("--port", process.env.PORT || 8000));
const HOST = arg("--host", "127.0.0.1");
const ALLOW_REMOTE = process.argv.includes("--allow-remote-edits");

const TYPES = {
  ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".ico": "image/x-icon",
  ".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".md": "text/plain; charset=utf-8",
};

const loopback = (a) => a === "127.0.0.1" || a === "::1" || a === "::ffff:127.0.0.1";
const localHostHeader = (h = "") => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(h);
// Edits come from this computer (or anyone, with --allow-remote-edits). The Host check blocks DNS-rebinding tricks.
const canEdit = (req) => ALLOW_REMOTE || (loopback(req.socket.remoteAddress) && localHostHeader(req.headers.host));

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((ok, fail) => {
    let s = "";
    req.setEncoding("utf8");
    req.on("data", (d) => { s += d; if (s.length > 1e6) { fail(new Error("request too large")); req.destroy(); } });
    req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch { fail(new Error("bad JSON")); } });
    req.on("error", fail);
  });
}

const known = (file) => typeof file === "string" && buildCatalog().items.some((i) => i.file === file);

function writeOverrides(o) {
  const sorted = Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  writeFileSync(join(ROOT, OVERRIDES), JSON.stringify(sorted, null, 2) + "\n");
}

async function upload(req, res, url) {
  const raw = (url.searchParams.get("name") || "").split(/[\\/]/).pop();
  const ext = extname(raw).toLowerCase();
  const folder = HTML_RE.test(ext) ? "explainers" : VIDEO_RE.test(ext) ? "videos" : null;
  const base = raw.slice(0, raw.length - ext.length).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!folder || !base) { req.resume(); return json(res, 400, { error: "Only .html, .mp4, .webm, .mov or .m4v files can be added." }); }
  const dir = join(ROOT, folder), name = base + ext, dest = join(dir, name);
  if (existsSync(dest) && url.searchParams.get("overwrite") !== "1") {
    req.resume();
    return json(res, 409, { error: `${folder}/${name} already exists.`, file: `${folder}/${name}` });
  }
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, `.upload-${process.pid}-${Date.now()}`);
  try {
    await pipeline(req, createWriteStream(tmp));
    renameSync(tmp, dest);
  } catch (e) {
    try { unlinkSync(tmp); } catch {}
    return json(res, 500, { error: "Upload failed: " + e.message });
  }
  console.log(`added   ${folder}/${name}`);
  json(res, 200, { file: `${folder}/${name}` });
}

async function remove(req, res) {
  const { file } = await readJson(req);
  if (!known(file)) return json(res, 404, { error: "No such item." });
  unlinkSync(join(ROOT, file));
  if (VIDEO_RE.test(file)) { const side = join(ROOT, file.replace(/\.[^.]+$/, ".json")); if (existsSync(side)) unlinkSync(side); }
  const o = readOverrides();
  if (file in o) { delete o[file]; writeOverrides(o); }
  console.log(`deleted ${file}`);
  json(res, 200, { ok: true });
}

async function editMeta(req, res) {
  const { file, title, description, tags, reset } = await readJson(req);
  if (!known(file)) return json(res, 404, { error: "No such item." });
  const o = readOverrides();
  if (reset) delete o[file];
  else o[file] = {
    title: String(title ?? "").trim().slice(0, 300),
    description: String(description ?? "").trim().slice(0, 5000),
    tags: (Array.isArray(tags) ? tags : []).map((t) => String(t).trim()).filter(Boolean).slice(0, 20),
  };
  writeOverrides(o);
  console.log(`${reset ? "reset  " : "edited "} ${file}`);
  json(res, 200, { ok: true });
}

function serveFile(req, res, pathname) {
  let p;
  try { p = decodeURIComponent(pathname); } catch { return json(res, 400, { error: "bad path" }); }
  if (p.endsWith("/")) p += "index.html";
  const parts = p.split("/").filter(Boolean);
  if (parts.some((s) => s.startsWith(".") || s === "node_modules")) return json(res, 404, { error: "Not found" });
  const file = resolve(ROOT, ...parts);
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return json(res, 404, { error: "Not found" });
  let st;
  try { st = statSync(file); } catch { return json(res, 404, { error: "Not found" }); }
  if (st.isDirectory()) { res.writeHead(302, { Location: pathname.replace(/\/?$/, "/") }); return res.end(); }

  const type = TYPES[extname(file).toLowerCase()] || "application/octet-stream";
  const head = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "no-cache" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (m && (m[1] || m[2])) { // ranges let the video player seek
    let start = m[1] ? +m[1] : Math.max(0, st.size - +m[2]);
    let end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
    if (start > end || start >= st.size) { res.writeHead(416, { "Content-Range": `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { ...head, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Content-Length": end - start + 1 });
    return req.method === "HEAD" ? res.end() : createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...head, "Content-Length": st.size });
  req.method === "HEAD" ? res.end() : createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname === "/catalog.json" && (req.method === "GET" || req.method === "HEAD")) {
      return json(res, 200, { ...buildCatalog(), local: true, canEdit: canEdit(req) });
    }
    if (url.pathname.startsWith("/api/")) {
      if (req.method !== "POST") return json(res, 405, { error: "POST only" });
      // The custom header can't be sent cross-site without a CORS preflight, which this server never approves.
      const origin = req.headers.origin;
      if (req.headers["x-library"] !== "1" || (origin && origin !== `http://${req.headers.host}`)) { req.resume(); return json(res, 403, { error: "Forbidden" }); }
      if (!canEdit(req)) { req.resume(); return json(res, 403, { error: "Editing is only allowed from the computer running the server." }); }
      if (url.pathname === "/api/upload") return await upload(req, res, url);
      if (url.pathname === "/api/delete") return await remove(req, res);
      if (url.pathname === "/api/meta") return await editMeta(req, res);
      return json(res, 404, { error: "Unknown action" });
    }
    if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "Method not allowed" });
    serveFile(req, res, url.pathname);
  } catch (e) {
    if (!res.headersSent) json(res, 400, { error: e.message });
  }
});

server.on("error", (e) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${PORT} is busy. Try: node scripts/serve.mjs --port ${PORT + 1}` : e.message);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const where = HOST === "127.0.0.1" || HOST === "localhost" ? "only this computer" : "other computers too";
  console.log(`Explainer Library: http://localhost:${PORT}  (${where} can open it)`);
  console.log(ALLOW_REMOTE ? "Anyone who can open it can add, edit and delete." : "Add, edit and delete work from this computer only.");
  console.log("Press Ctrl+C to stop.");
});
