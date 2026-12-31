// The engine over HTTP for a browser on this same device. Listens on 127.0.0.1 only and
// answers only صدى's own page: other sites open in the browser can't use it.
import http from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

export function serveLocal(handle, { port = 4747, host = "127.0.0.1" } = {}) {
  const local = host === "127.0.0.1";
  const server = http.createServer(async (req, res) => {
    try {
      const origin = `http://${req.headers.host}`;
      const site = req.headers["sec-fetch-site"];
      const foreign = (req.headers.origin && req.headers.origin !== origin) || (site && site !== "same-origin" && site !== "none");
      // The Host check stops DNS rebinding, the other two stop plain cross-site calls.
      if ((local && !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || "")) || (foreign && req.url.startsWith("/api/"))) {
        res.writeHead(403).end();
        return;
      }
      const body = req.method === "GET" || req.method === "HEAD" ? undefined : Readable.toWeb(req);
      const r = await handle(new Request(origin + req.url, { method: req.method, headers: req.headers, body, duplex: "half" }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      if (!r.body || req.method === "HEAD") res.end();
      else await pipeline(Readable.fromWeb(r.body), res);
    } catch {
      // The browser drops media requests all the time (seeking, next song).
      if (!res.headersSent) res.writeHead(500);
      res.destroy();
    }
  });
  return new Promise((ok, fail) => {
    server.once("error", fail);
    server.listen(port, host, () => ok({ url: `http://${local ? "localhost" : host}:${server.address().port}`, close: () => server.close() }));
  });
}
