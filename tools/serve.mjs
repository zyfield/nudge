// Tiny static server for the manual fixture: content scripts only run on
// http(s) pages, so test/manual.html has to be served, not opened from disk.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const root = path.join(process.cwd(), "test");
const port = Number(process.env.PORT || 8765);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  const relative = url.pathname === "/" ? "manual.html" : decodeURIComponent(url.pathname);
  const file = path.join(root, path.normalize(relative).replace(/^(\.\.[/\\])+/, ""));

  if (!file.startsWith(root)) {
    response.writeHead(403);
    response.end("forbidden");
    return;
  }

  fs.readFile(file, (error, data) => {
    if (error) {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("not found");
      return;
    }
    response.writeHead(200, {
      "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "cache-control": "no-store",
    });
    response.end(data);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`fixture: http://127.0.0.1:${port}/manual.html`);
});
