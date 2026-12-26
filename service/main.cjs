"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// service/main.ts
var import_node_http = require("node:http");
var import_promises = require("node:fs/promises");
var import_node_fs = require("node:fs");
var import_node_path = __toESM(require("node:path"), 1);
var PORT = Number(process.env.OPENCHAMBER_SERVICE_PORT || 0);
var TOKEN = process.env.OPENCHAMBER_SERVICE_TOKEN || "";
var DATA_DIR = process.env.OPENCHAMBER_SERVICE_DATA_DIR || import_node_path.default.join(process.cwd(), ".library-data");
var BOOKS_DIR = import_node_path.default.join(DATA_DIR, "books");
var MAX_BYTES = 64 * 1024 * 1024;
var safeId = (value) => /^[a-z0-9][a-z0-9-]{0,127}$/i.test(value) ? value : null;
var store = /* @__PURE__ */ new Map();
var readBody = async (req) => {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = chunk;
    total += buf.length;
    if (total > MAX_BYTES) throw Object.assign(new Error("File is larger than 64 MB."), { status: 413 });
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
};
var metaPath = (id) => import_node_path.default.join(BOOKS_DIR, `${id}.json`);
var epubPath = (id) => import_node_path.default.join(BOOKS_DIR, `${id}.epub`);
var saveMeta = async (meta) => {
  await (0, import_promises.writeFile)(metaPath(meta.id), JSON.stringify(meta), "utf8");
  store.set(meta.id, meta);
};
var loadAll = async () => {
  await (0, import_promises.mkdir)(BOOKS_DIR, { recursive: true });
  const names = await (0, import_promises.readdir)(BOOKS_DIR).catch(() => []);
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    try {
      const meta = JSON.parse(await (0, import_promises.readFile)(import_node_path.default.join(BOOKS_DIR, name), "utf8"));
      if (meta.id && safeId(meta.id) && (0, import_node_fs.existsSync)(epubPath(meta.id))) store.set(meta.id, meta);
    } catch {
    }
  }
};
var guessTitle = (fileName) => fileName.replace(/\.epub$/i, "").replace(/[-_]+/g, " ").trim() || "Untitled book";
var sendJson = (res, status, body) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) });
  res.end(payload);
};
var authed = (req) => {
  if (!TOKEN) return true;
  return req.headers.authorization === `Bearer ${TOKEN}`;
};
var server = (0, import_node_http.createServer)(async (req, res) => {
  try {
    if (!authed(req)) {
      sendJson(res, 401, { message: "Unauthorized." });
      return;
    }
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const pathname = url.pathname;
    if (req.method === "GET" && pathname === "/health") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (req.method === "GET" && pathname === "/books") {
      const books = [...store.values()].sort((a, b) => b.addedAt - a.addedAt);
      sendJson(res, 200, books);
      return;
    }
    if (req.method === "PUT" && pathname === "/books") {
      const name = url.searchParams.get("name") || "book.epub";
      const body = await readBody(req);
      if (body.length === 0) {
        sendJson(res, 400, { message: "Empty file." });
        return;
      }
      let hash = 2166136261;
      const step = Math.max(1, Math.floor(body.length / 4096));
      for (let i = 0; i < body.length; i += step) {
        hash ^= body[i] ?? 0;
        hash = Math.imul(hash, 16777619) >>> 0;
      }
      hash ^= body.length;
      const hashHex = hash.toString(16).padStart(8, "0");
      const stem = name.replace(/\.epub$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
      const id = `${stem || "book"}-${hashHex}`;
      const existing = store.get(id);
      if (existing) {
        sendJson(res, 200, existing);
        return;
      }
      const meta = {
        id,
        title: url.searchParams.get("title")?.trim() || guessTitle(name),
        author: url.searchParams.get("author")?.trim() || "",
        fileName: name,
        size: body.length,
        addedAt: Date.now()
      };
      const tmp = `${epubPath(id)}.tmp`;
      await (0, import_promises.writeFile)(tmp, body);
      await (0, import_promises.rename)(tmp, epubPath(id));
      await saveMeta(meta);
      sendJson(res, 200, meta);
      return;
    }
    if (req.method === "GET" && pathname === "/books/file") {
      const id = safeId(url.searchParams.get("id") || "");
      if (!id || !store.has(id)) {
        sendJson(res, 404, { message: "Book not found." });
        return;
      }
      const bytes = await (0, import_promises.readFile)(epubPath(id));
      res.writeHead(200, { "Content-Type": "application/epub+zip", "Content-Length": bytes.length });
      res.end(bytes);
      return;
    }
    if (req.method === "DELETE" && pathname === "/books/file") {
      const id = safeId(url.searchParams.get("id") || "");
      if (!id) {
        sendJson(res, 404, { message: "Book not found." });
        return;
      }
      await (0, import_promises.rm)(epubPath(id), { force: true });
      await (0, import_promises.rm)(metaPath(id), { force: true });
      store.delete(id);
      sendJson(res, 200, { deleted: true });
      return;
    }
    sendJson(res, 404, { message: "Not found." });
  } catch (error) {
    const status = error.status ?? 500;
    sendJson(res, status, { message: error instanceof Error ? error.message : "Library service error." });
  }
});
var main = async () => {
  await loadAll();
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`book-reader library service on 127.0.0.1:${PORT}`);
  });
};
void main().catch((error) => {
  console.error("book-reader library service failed to start", error);
  process.exit(1);
});
var shutdown = () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2e3).unref();
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
