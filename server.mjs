import http from "node:http";
import fs from "node:fs/promises";
const root = new URL("./", import.meta.url),
  port = Number(process.env.PORT ?? 4173),
  base = process.env.BASE_PATH ?? "/";
if (
  !Number.isInteger(port) ||
  port < 0 ||
  port > 65535 ||
  !/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base)
)
  throw Error("Invalid PORT or BASE_PATH.");
const files = new Map([
  ["index.html", "text/html"],
  ["styles.css", "text/css"],
  ["assets/rainline-hero.jpg", "image/jpeg"],
  ["assets/rainline-loop.webp", "image/webp"],
  ["assets/mark.svg", "image/svg+xml"],
  ...["app", "core", "print", "locale"].map((v) => [
    "src/" + v + ".mjs",
    "text/javascript",
  ]),
]);
const sv = http
  .createServer(async (req, res) => {
    let path;
    try {
      path = new URL(req.url, "http://127.0.0.1").pathname;
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const rel = path.startsWith(base)
      ? path.slice(base.length) || "index.html"
      : null;
    if (!files.has(rel)) {
      res.writeHead(404).end("Not found");
      return;
    }
    try {
      const b = await fs.readFile(new URL(rel, root));
      res
        .writeHead(200, {
          "Content-Type": files.get(rel) + "; charset=utf-8",
          "Content-Length": b.length,
          "Cache-Control": "no-cache",
          "X-Content-Type-Options": "nosniff",
        })
        .end(req.method === "HEAD" ? undefined : b);
    } catch {
      res.writeHead(500).end();
    }
  })
  .listen(port, "127.0.0.1", () =>
    console.log("http://127.0.0.1:" + sv.address().port + base),
  );
