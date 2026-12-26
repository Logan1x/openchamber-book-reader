import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.OPENCHAMBER_SERVICE_PORT || 0);
const TOKEN = process.env.OPENCHAMBER_SERVICE_TOKEN || '';
const DATA_DIR = process.env.OPENCHAMBER_SERVICE_DATA_DIR || path.join(process.cwd(), '.library-data');
const BOOKS_DIR = path.join(DATA_DIR, 'books');
const MAX_BYTES = 64 * 1024 * 1024;

type BookMeta = {
  id: string;
  title: string;
  author: string;
  fileName: string;
  size: number;
  addedAt: number;
};

const safeId = (value: string): string | null => /^[a-z0-9][a-z0-9-]{0,127}$/i.test(value) ? value : null;

const store = new Map<string, BookMeta>();

const readBody = async (req: IncomingMessage): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    total += buf.length;
    if (total > MAX_BYTES) throw Object.assign(new Error('File is larger than 64 MB.'), { status: 413 });
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
};

const metaPath = (id: string) => path.join(BOOKS_DIR, `${id}.json`);
const epubPath = (id: string) => path.join(BOOKS_DIR, `${id}.epub`);

const saveMeta = async (meta: BookMeta): Promise<void> => {
  await writeFile(metaPath(meta.id), JSON.stringify(meta), 'utf8');
  store.set(meta.id, meta);
};

const loadAll = async (): Promise<void> => {
  await mkdir(BOOKS_DIR, { recursive: true });
  const names = await readdir(BOOKS_DIR).catch(() => [] as string[]);
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    try {
      const meta = JSON.parse(await readFile(path.join(BOOKS_DIR, name), 'utf8')) as BookMeta;
      if (meta.id && safeId(meta.id) && existsSync(epubPath(meta.id))) store.set(meta.id, meta);
    } catch { /* skip unreadable */ }
  }
};

const guessTitle = (fileName: string): string => fileName.replace(/\.epub$/i, '').replace(/[-_]+/g, ' ').trim() || 'Untitled book';

const sendJson = (res: ServerResponse, status: number, body: unknown): void => {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) });
  res.end(payload);
};

const authed = (req: IncomingMessage): boolean => {
  if (!TOKEN) return true;
  return req.headers.authorization === `Bearer ${TOKEN}`;
};

const server = createServer(async (req, res) => {
  try {
    if (!authed(req)) {
      sendJson(res, 401, { message: 'Unauthorized.' });
      return;
    }
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = url.pathname;

    if (req.method === 'GET' && pathname === '/health') {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'GET' && pathname === '/books') {
      const books = [...store.values()].sort((a, b) => b.addedAt - a.addedAt);
      sendJson(res, 200, books);
      return;
    }

    if (req.method === 'PUT' && pathname === '/books') {
      const name = url.searchParams.get('name') || 'book.epub';
      const body = await readBody(req);
      if (body.length === 0) {
        sendJson(res, 400, { message: 'Empty file.' });
        return;
      }
      // Derive the id the same way the panel does so re-imports dedupe.
      let hash = 0x811c9dc5;
      const step = Math.max(1, Math.floor(body.length / 4096));
      for (let i = 0; i < body.length; i += step) {
        hash ^= body[i] ?? 0;
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
      hash ^= body.length;
      const hashHex = hash.toString(16).padStart(8, '0');
      const stem = name.replace(/\.epub$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
      const id = `${stem || 'book'}-${hashHex}`;
      const existing = store.get(id);
      if (existing) {
        sendJson(res, 200, existing);
        return;
      }
      const meta: BookMeta = {
        id,
        title: url.searchParams.get('title')?.trim() || guessTitle(name),
        author: url.searchParams.get('author')?.trim() || '',
        fileName: name,
        size: body.length,
        addedAt: Date.now(),
      };
      const tmp = `${epubPath(id)}.tmp`;
      await writeFile(tmp, body);
      await rename(tmp, epubPath(id));
      await saveMeta(meta);
      sendJson(res, 200, meta);
      return;
    }

    if (req.method === 'GET' && pathname === '/books/file') {
      const id = safeId(url.searchParams.get('id') || '');
      if (!id || !store.has(id)) {
        sendJson(res, 404, { message: 'Book not found.' });
        return;
      }
      const bytes = await readFile(epubPath(id));
      res.writeHead(200, { 'Content-Type': 'application/epub+zip', 'Content-Length': bytes.length });
      res.end(bytes);
      return;
    }

    if (req.method === 'DELETE' && pathname === '/books/file') {
      const id = safeId(url.searchParams.get('id') || '');
      if (!id) {
        sendJson(res, 404, { message: 'Book not found.' });
        return;
      }
      await rm(epubPath(id), { force: true });
      await rm(metaPath(id), { force: true });
      store.delete(id);
      sendJson(res, 200, { deleted: true });
      return;
    }

    sendJson(res, 404, { message: 'Not found.' });
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500;
    sendJson(res, status, { message: error instanceof Error ? error.message : 'Library service error.' });
  }
});

const main = async (): Promise<void> => {
  await loadAll();
  server.listen(PORT, '127.0.0.1', () => {
    // eslint-disable-next-line no-console
    console.log(`book-reader library service on 127.0.0.1:${PORT}`);
  });
};

void main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('book-reader library service failed to start', error);
  process.exit(1);
});

const shutdown = (): void => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
