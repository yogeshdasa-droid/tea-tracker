"use strict";
/* Shows the app on a phone over the home Wi-Fi. Off until switched on in the app.
   Only answers devices on the local network, and the data needs the secret key from the QR code. */
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const TYPES = { ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".jpg":"image/jpeg", ".png":"image/png" };
const PAGES = /^\/(?:index\.html|app\.css|store\.js|logic\.js|ui\/[a-z]+\.js|build\/icon\.png|data\/(?:teas|product-images|birds)\.js|(?:images|product-images)\/[a-z0-9-]+\.jpg)$/;
const isLocal = (a) => /^(?:::ffff:)?(?:10\.|127\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(a || "") || a === "::1";

function addresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const i of list || [])
    if (i.family === "IPv4" && !i.internal && isLocal(i.address) && !i.address.startsWith("169.254."))
      out.push({ ip:i.address, score:/virtual|vethernet|wsl|vmware|vbox|docker|vpn|tailscale|zerotier|bluetooth/i.test(name) ? 2 : /wi-?fi|wlan|ethernet/i.test(name) ? 0 : 1 });
  return out.sort((a, b) => a.score - b.score).map(x => x.ip);
}

function start({ root, port, key, getStore, getRev, apply }) {
  const wanted = crypto.createHash("sha256").update(key).digest();
  const allowed = (req) => crypto.timingSafeEqual(crypto.createHash("sha256").update(String(req.headers["x-tea-key"] || "")).digest(), wanted);
  const server = http.createServer((req, res) => {
    const send = (code, body = /** @type {string | Buffer} */ (""), type = "text/plain; charset=utf-8", more = {}) => { res.writeHead(code, { "Content-Type":type, "Cache-Control":"no-cache", "X-Content-Type-Options":"nosniff", "Referrer-Policy":"no-referrer", ...more }); res.end(body); };
    if (!isLocal(req.socket.remoteAddress)) return req.socket.destroy();
    const url = req.url.split("?")[0];
    if (req.method === "GET" && url === "/rev") return allowed(req) ? send(200, String(getRev())) : send(403);
    if (req.method === "POST" && url === "/sync") {
      if (!allowed(req)) return send(403);
      const parts = []; let size = 0;
      req.on("data", (c) => { size += c.length; if (size > 30e6) { send(413); req.destroy(); } else parts.push(c); });
      req.on("end", () => {
        if (res.writableEnded) return;
        let patch; try { patch = JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { return send(400); }
        try { apply(patch); } catch { return send(503); } // not on the disk yet: the phone keeps its changes and sends them again
        send(200, JSON.stringify({ rev:getRev(), store:getStore() }), "application/json");
      });
      return;
    }
    const file = url === "/" ? "/index.html" : url;
    if (req.method !== "GET" || !PAGES.test(file)) return send(404);
    fs.readFile(path.join(root, file), (err, data) => {
      if (err) return send(404);
      const tag = '"' + crypto.createHash("sha256").update(data).digest("base64url").slice(0, 22) + '"'; // the phone only downloads what changed
      if (req.headers["if-none-match"] === tag) return send(304, "", undefined, { ETag:tag });
      send(200, data, TYPES[path.extname(file)], { ETag:tag });
    });
  });
  return new Promise((ok, fail) => { server.once("error", fail); server.listen(port, "0.0.0.0", () => { server.off("error", fail); server.on("error", () => {}); ok(server); }); });
}
module.exports = { start, addresses };
