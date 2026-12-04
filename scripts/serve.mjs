/* serve.mjs — a static server for web/, with no dependencies.
 *
 * The app is plain files and runs from disk, but a service worker and fetch()
 * both need an http origin, so this exists to give it one. Deliberately not
 * `npx serve`: a dev command that needs the network to start is a dev command
 * that fails on a train.
 *
 * Byte ranges are served, as a static host does: the mock test recordings are
 * long, and a browser plays (and seeks) one by asking for parts of it.
 *
 *   node scripts/serve.mjs [dir] [port] [--dev] [--open]
 *
 * dir is web/ unless another is given. --dev turns offline caching off, so a
 * reload always shows the files as they are now, and serves on port 5178
 * rather than 5179: each keeps its own address, so a release's service worker
 * never stands in front of the files being edited. --open opens the page in
 * the default browser once it is up. scripts/run.sh and scripts/run.ps1 run it.
 */
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { join, normalize, extname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const flags = args.filter(arg => arg.startsWith("--"));
const [dirArg, portArg] = args.filter(arg => !arg.startsWith("--"));
const dev = flags.includes("--dev");
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIR  = dirArg || join(ROOT, "web");
const LOCAL_SOURCES = fileURLToPath(new URL("../sources/tests/", import.meta.url));
const PORT = +(portArg || (dev ? 5178 : 5179));

const TYPES = {
  ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8",
  ".mjs":"text/javascript; charset=utf-8", ".wasm":"application/wasm",
  ".css":"text/css; charset=utf-8",   ".json":"application/json; charset=utf-8",
  ".webmanifest":"application/manifest+json", ".png":"image/png", ".jpg":"image/jpeg", ".jpeg":"image/jpeg",
  ".webp":"image/webp", ".svg":"image/svg+xml", ".woff2":"font/woff2", ".ico":"image/x-icon",
  ".mp3":"audio/mpeg", ".m4a":"audio/mp4", ".ogg":"audio/ogg", ".webm":"audio/webm",
  ".wav":"audio/wav", ".aac":"audio/aac", ".pdf":"application/pdf",
};

/* "bytes=start-end", "bytes=start-" or "bytes=-suffix", inside the file; null
   for anything else, which is answered 416. */
function byteRange(header, size){
  const m = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if(!m || size === 0 || (!m[1] && !m[2])) return null;
  const last = size - 1;
  if(!m[1]){
    const suffix = Number(m[2]);
    return Number.isSafeInteger(suffix) && suffix > 0 ? {start: Math.max(0, size - suffix), end: last} : null;
  }
  const start = Number(m[1]), end = m[2] ? Number(m[2]) : last;
  if(!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > last || end < start) return null;
  return {start, end: Math.min(end, last)};
}

/* The default browser, through each system's own opener. */
function openBrowser(url){
  const [command, list] = process.platform === "win32" ? ["cmd", ["/d", "/c", "start", "", url]]
    : process.platform === "darwin" ? ["open", [url]]
    : ["xdg-open", [url]];
  spawn(command, list, {stdio: "ignore", detached: process.platform !== "win32"})
    .on("error", () => console.log(`Open ${url} in your browser.`))
    .unref();
}

const server = createServer((req, res) => {
  let path;
  try{ path = decodeURIComponent(new URL(req.url, "http://x").pathname); }
  catch{ res.writeHead(400); return res.end("bad request"); }
  if(path.endsWith("/")) path += "index.html";
  /* normalize() collapses any ../ before it can climb out of DIR — and on
     Windows it hands back a leading backslash as well, so that is stripped
     too, before anything is matched against the result. */
  const clean = normalize(path).replace(/^(\.\.[/\\])+/, "").replace(/^[/\\]+/, "");
  /* The mock tests' source documents (sources/tests/) are kept on this machine
     and out of the site; in development they are lent to the Test tab as
     data/tests/sources/, so its link to the HSK guide works here. */
  const lent = dev && /^data[/\\]tests[/\\]sources[/\\]/.test(clean);
  const file = lent ? join(LOCAL_SOURCES, clean.slice("data/tests/sources/".length)) : join(DIR, clean);

  let info;
  try{ info = statSync(file); }catch{ res.writeHead(404); return res.end("not found"); }
  if(info.isDirectory()){ res.writeHead(404); return res.end("not found"); }

  // Use the worker's existing development mode on the preview origin. It
  // retires any previous release cache and lets edits through immediately.
  if(dev && clean === "sw.js"){
    const worker = readFileSync(file, "utf8").replace(/^const CACHE = "hskker-[0-9a-f]{12}";$/m,
      'const CACHE = "hskker-__BUILD__";');
    res.writeHead(200, {"content-type":TYPES[".js"], "cache-control":"no-store"});
    return res.end(worker);
  }

  const headers = {
    "content-type": TYPES[extname(file).toLowerCase()] || "application/octet-stream",
    "content-length": info.size,
    "accept-ranges": "bytes",
    // The point of running this is to see the current files, not yesterday's.
    "cache-control": "no-cache",
  };
  let range;
  if(req.headers.range && req.method === "GET"){
    range = byteRange(req.headers.range, info.size);
    if(!range){
      res.writeHead(416, {...headers, "content-length": 0, "content-range": `bytes */${info.size}`});
      return res.end();
    }
    headers["content-length"] = range.end - range.start + 1;
    headers["content-range"] = `bytes ${range.start}-${range.end}/${info.size}`;
  }
  res.writeHead(range ? 206 : 200, headers);
  if(req.method === "HEAD") return res.end();
  const stream = createReadStream(file, range);
  res.on("close", () => stream.destroy());
  stream.on("error", () => res.destroy()).pipe(res);
});

/* A second copy on the same port is the common case: say so plainly rather
   than with a stack trace. */
server.on("error", err => {
  console.error(err.code === "EADDRINUSE"
    ? `Port ${PORT} is in use. The app may already be running at http://localhost:${PORT}/; to run another copy, give another port.`
    : err.message);
  process.exit(1);
});

server.listen(PORT, () => {
  const url = `http://localhost:${PORT}/`;
  const served = relative(ROOT, DIR).split(sep).join("/") || ".";
  console.log(`${served}/ → ${url}${dev ? " (development: offline caching off)" : ""}`);
  if(flags.includes("--open")) openBrowser(url);
});
