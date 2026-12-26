# Book Reader for OpenChamber

A Kindle-style EPUB reader for the OpenChamber sidebar rail. Import `.epub` files, pick a book, and read while the agent works — your place, font and theme are remembered per book.

## What it does

- **Library** with real book covers (extracted from each EPUB and cached locally), title, author, and a resume line like `9% · Ch. 01: The Agentic Engineering Landscape`.
- **Reader** built around a calm paper page with minimal chrome: progress line at the top, book/chapter in the header, `‹` / `›` page-turn controls and a Kindle-style footer (`9% · 8 min left in chapter`).
- **Contents drawer** (list icon in the header): every TOC entry, nested sub-sections indented, the current chapter highlighted and scrolled into view. Tapping any entry jumps there (including section anchors).
- **Working in-book links**: cross-chapter links, table-of-contents pages inside the book, footnote jumps and anchors all navigate now. External `http(s)` links open in the browser. After a link or footnote jump a floating **Back** pill returns you to where you were.
- **Aa reading settings** (bottom sheet):
  - Theme — Paper, Sepia, Dark.
  - Font — Literary (bundled Literata, a Bookerly-style reading face), Classic (Linux Libertine/Palatino stack), Modern (humanist sans), Easy read.
  - Text size slider (13–26 px) with `A−` / `A+`.
  - Line spacing — Compact, Standard, Relaxed.
  - Margins — Narrow, Medium, Wide.
  - Reset typography. Changes preview live behind the sheet and persist between visits.
- **Keyboard** while reading: `←` / `→`, `PgUp` / `PgDn`, `Space` turn pages (scrolling within a chapter, then crossing chapters), `Home` / `End` jump to chapter edges, `Esc` closes sheets, `Tab` stays trapped in open sheets.
- Import one or more `.epub` files (Import button, or drag & drop onto the library). Books stay on this machine.

## How it works

```
panel (iframe) --serviceRequest(bytes)--> host --> library service (Node, loopback)
                                                        |
                                              OPENCHAMBER_SERVICE_DATA_DIR/books/
```

- **Panel** (`src/main.ts`): library, reading state, sheets, typography variables. Fetches book bytes through the host (`serviceRequest`), unzips and sanitizes chapters in the browser with JSZip, renders chapter HTML as plain DOM. Covers are downscaled on a canvas to a small JPEG and saved under `cover:<bookId>` in extension storage (each value stays under the 64 KiB storage cap).
- **Service** (`service/main.ts`): a tiny loopback HTTP server the host spawns. It owns the library on disk (`<id>.epub` + `<id>.json` under the extension's data dir) because extension storage is capped at 2 MiB — too small for book files. Max one import: 64 MB.
- **EPUB parser** (`src/domain/epub.ts`): reads metadata, cover, spine and the real table of contents (EPUB3 nav document or EPUB2 NCX, with nesting depth and `#anchors`), computes word counts for reading-time estimates, strips scripts/styles/frames/handlers, and inlines images and fonts as data URLs. Nav paragraphs use plain regexes on purpose — the guest frame cannot script nested render frames, so epub.js-style renderers are not an option.
- **Settings** (`src/domain/settings.ts`): typography defaults, font stacks, spacing/margin tables, storage sanitisation and reading-time maths. Each typography setting is stored under its own small extension-storage key (`font-size`, `reading-theme`, `font-family`, `line-spacing`, `page-margin`).
- **Font**: Literata (variable, latin subset, normal + italic) is bundled into the panel bundle as data URLs from `@fontsource-variable/literata`, so it works offline inside the sandboxed frame.

## Install in OpenChamber

### From GitHub

1. Open **Settings → Extensions → Add**.
2. Paste the repository URL and choose **Add**:

```text
https://github.com/Logan1x/openchamber-book-reader.git
```

3. Approve the **service** capability (needed to start the library service).

Or click the install link on desktop:

```text
openchamber://extensions/install?url=https%3A%2F%2Fgithub.com%2FLogan1x%2Fopenchamber-book-reader.git
```

Git installs self-update from **Settings → Extensions** when the repository's `version` is bumped. The built `panel/main.js` and `service/main.cjs` are kept in the repository, so a plain clone or git install works without building.

### From a local checkout

Folder installs run live from the checkout folder. In OpenChamber:

**Settings → Extensions → Add** → paste the absolute path → approve the **service** capability:

```
/home/khushal/openchamber-extensions/book-reader
```

Or via install link:

```
openchamber://extensions/install?path=/home/khushal/openchamber-extensions/book-reader
```

OpenChamber version `2.11.2` or newer is required. After an update, close and reopen the rail panel (or reload OpenChamber) to load the new panel bundle. The service code only changes on the next OpenChamber restart or a service reset; the panel works with the previous service version too.

## Development

```bash
npm install --include=dev
npm run check   # typecheck, unit tests, and esbuild bundle (panel + service)
```

`npm run build` writes `panel/main.js` (IIFE, fonts inlined) and `service/main.cjs` (Node CJS). After a rebuild, reopen the panel in OpenChamber.

### Layout

```
package.json             manifest (rail panel + local service)
icon.svg                 rail icon (transparent line-art open book + bookmark, mask-ready)
panel/index.html         panel HTML shell
panel/main.js            built browser bundle
service/main.ts          library HTTP service (loopback)
service/main.cjs         built service bundle
src/main.ts              panel UI, library, reader, sheets, state
src/client.ts            serviceRequest wrappers (list / upload / download / delete)
src/domain/epub.ts       EPUB parse: TOC, chapters, cover, sanitize + inline resources
src/domain/library.ts    library types, progress math, id hashing (no DOM/SDK)
src/domain/settings.ts   typography settings, font stacks, reading-time labels
src/styles.ts            library + reader themes and layout CSS
src/assets.d.ts          *.woff2 module type for bundled fonts
test/                    node:test unit tests (library, settings, EPUB parser)
```
