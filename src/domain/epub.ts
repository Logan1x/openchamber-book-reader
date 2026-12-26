import JSZip from 'jszip';

export type TocEntry = {
  /** Display label from the book's table of contents. */
  label: string;
  /** Zip path of the target document. */
  href: string;
  /** Fragment to scroll to inside the target document ('' for the top). */
  anchor: string;
  /** 0 for top-level entries, 1 for sub-sections, etc. */
  depth: number;
  /** Index into ParsedBook.chapters, or -1 when the target is not a spine chapter. */
  chapterIndex: number;
};

export type Chapter = {
  /** Display title (from TOC, chapter heading, or file stem). */
  title: string;
  /** Zip path of the chapter document. */
  href: string;
  html: string;
  /** Approximate word count, for reading-time estimates. */
  wordCount: number;
};

export type ParsedBook = {
  title: string;
  author: string;
  chapters: Chapter[];
  toc: TocEntry[];
  /** Cover image as a data URL, when the EPUB declares one. */
  cover: string | null;
};

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  copy: '©',
  reg: '®',
  trade: '™',
};

/** Decode the handful of entities that appear in titles and XML metadata. */
export const decodeEntities = (value: string): string => (
  value.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (match, dec, hex, name) => {
    if (dec !== undefined) {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (hex !== undefined) {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[String(name).toLowerCase()] ?? match;
  })
);

const textOf = (xml: string, tag: string): string => {
  const match = xml.match(new RegExp(`<[^>]*:?${tag}\\b[^>]*>([^<]*)</`, 'i'));
  return decodeEntities(match?.[1] ?? '').trim().replace(/\s+/g, ' ');
};

const attr = (tag: string, name: string): string => {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i'))
    ?? tag.match(new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`, 'i'));
  return match?.[1] ?? '';
};

/** Resolve a relative href (e.g. ../Images/a.jpg) against a zip path directory. */
export const resolvePath = (baseFile: string, ref: string): string => {
  const clean = (ref.split('#')[0] ?? '').split('?')[0] ?? '';
  const dir = baseFile.includes('/') ? baseFile.slice(0, baseFile.lastIndexOf('/')) : '';
  const joined = clean.startsWith('/') ? clean.slice(1) : dir ? `${dir}/${clean}` : clean;
  const parts: string[] = [];
  for (const part of joined.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  try {
    return decodeURIComponent(parts.join('/'));
  } catch {
    return parts.join('/');
  }
};

const splitTarget = (ref: string): { path: string; anchor: string } => {
  const hashIndex = ref.indexOf('#');
  const pathPart = hashIndex >= 0 ? ref.slice(0, hashIndex) : ref;
  const anchorRaw = hashIndex >= 0 ? ref.slice(hashIndex + 1) : '';
  let anchor = anchorRaw;
  try {
    anchor = decodeURIComponent(anchorRaw);
  } catch { /* keep raw */ }
  return { path: pathPart.split('?')[0] ?? '', anchor };
};

type RawToc = { label: string; src: string; depth: number };

/** Parse an EPUB3 nav document into TOC entries with nesting depth. */
const parseNavToc = (navHtml: string): RawToc[] => {
  const cleaned = navHtml.replace(/<!--[\s\S]*?-->/g, '');
  const navs = [...cleaned.matchAll(/<nav\b([^>]*)>([\s\S]*?)<\/nav\s*>/gi)];
  const tocNav = navs.find((match) => /\bepub:type\s*=\s*["'][^"']*\btoc\b/i.test(match[1] ?? ''))
    ?? navs[0];
  const scope = tocNav?.[2] ?? cleaned;
  const entries: RawToc[] = [];
  let listDepth = 0;
  const tokenRe = /<(\/?)(?:ol|ul)\b[^>]*>|<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;
  for (const match of scope.matchAll(tokenRe)) {
    if (match[1] !== undefined) {
      if (match[1] === '/') listDepth = Math.max(0, listDepth - 1);
      else listDepth += 1;
      continue;
    }
    const href = attr(match[2] ?? '', 'href');
    if (!href) continue;
    const label = decodeEntities((match[3] ?? '').replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    entries.push({ label: label || 'Chapter', src: href, depth: Math.max(0, listDepth - 1) });
  }
  return entries;
};

/** Parse an EPUB2 NCX table of contents into entries with nesting depth. */
const parseNcxToc = (ncx: string): RawToc[] => {
  const cleaned = ncx.replace(/<!--[\s\S]*?-->/g, '');
  const entries: RawToc[] = [];
  const stack: RawToc[] = [];
  let inText = false;
  const tokenRe = /<\s*(\/?)\s*(navPoint|text|content)\b([^>]*)>|([^<]+)/gi;
  for (const match of cleaned.matchAll(tokenRe)) {
    if (match[4] !== undefined) {
      if (inText && stack.length > 0) {
        stack[stack.length - 1]!.label += decodeEntities(match[4]);
      }
      continue;
    }
    const closing = match[1] === '/';
    const tag = (match[2] ?? '').toLowerCase();
    const attrs = match[3] ?? '';
    if (tag === 'navpoint') {
      if (closing) {
        stack.pop();
      } else {
        const entry: RawToc = { label: '', src: '', depth: stack.length };
        entries.push(entry);
        stack.push(entry);
      }
    } else if (tag === 'text') {
      inText = !closing;
    } else if (tag === 'content' && !closing) {
      const src = attr(attrs, 'src');
      if (src && stack.length > 0) stack[stack.length - 1]!.src = src;
    }
  }
  return entries
    .filter((entry) => entry.src !== '')
    .map((entry) => ({
      ...entry,
      label: entry.label.replace(/\s+/g, ' ').trim() || 'Chapter',
    }));
};

const countWords = (html: string): number => {
  const text = decodeEntities(html.replace(/<[^>]+>/g, ' '));
  let count = 0;
  for (const token of text.split(/\s+/)) {
    if (/[A-Za-z0-9]/.test(token)) count += 1;
  }
  return count;
};

const shorten = (text: string, max: number): string => (
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
);

const cleanText = (html: string): string => (
  decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
);

const fallbackChapterTitle = (stem: string, isNav: boolean, raw: string): string => {
  if (isNav) return 'Contents';
  const rawTitle = textOf(raw, 'title');
  if (rawTitle && rawTitle.length > 1 && !/^untitled$/i.test(rawTitle) && !rawTitle.includes('.')) {
    return shorten(rawTitle, 100);
  }
  const body = raw.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i)?.[1] ?? raw;
  const heading = body.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]\s*>/i)?.[1];
  if (heading) {
    const headingText = cleanText(heading);
    if (headingText) return shorten(headingText, 90);
  }
  if (/^title[ _-]?page$/i.test(stem)) return 'Title page';
  if (/^cover$/i.test(stem)) return 'Cover';
  const spaced = stem.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!spaced) return 'Chapter';
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/**
 * Parse an EPUB (zip) into ordered chapters, a table of contents, and a cover.
 * Spine items are kept in reading order, sanitized, with referenced images and
 * fonts inlined as data URLs so chapters render inside the sandboxed panel.
 */
export const parseEpub = async (bytes: Uint8Array): Promise<ParsedBook> => {
  const zip = await JSZip.loadAsync(bytes);
  const files = new Map(Object.keys(zip.files).map((name) => [name, zip.files[name]!]));

  const container = files.get('META-INF/container.xml');
  if (!container) throw new Error('Not an EPUB: missing META-INF/container.xml.');
  const containerXml = await container.async('string');
  const opfPath = attr(containerXml.match(/<rootfile\b[^>]*>/i)?.[0] ?? '', 'full-path');
  if (!opfPath) throw new Error('Not an EPUB: no rootfile in container.xml.');
  const opfFile = files.get(opfPath);
  if (!opfFile) throw new Error('Not an EPUB: package document not found.');
  const opfXml = await opfFile.async('string');

  const metadata = opfXml.match(/<metadata\b[^>]*>([\s\S]*?)<\/metadata>/i)?.[1] ?? '';
  const title = textOf(metadata, 'title') || 'Untitled book';
  const author = textOf(metadata, 'creator');

  type Item = { id: string; href: string; mediaType: string; properties: string };
  const manifest = new Map<string, Item>();
  for (const match of opfXml.matchAll(/<item\b([^>]*?)\/?>/gi)) {
    const tag = match[1] ?? '';
    const id = attr(tag, 'id');
    const href = attr(tag, 'href');
    if (!id || !href) continue;
    manifest.set(id, {
      id,
      href: resolvePath(opfPath, href),
      mediaType: attr(tag, 'media-type'),
      properties: attr(tag, 'properties'),
    });
  }

  const spineIds: string[] = [];
  const spineMatch = opfXml.match(/<spine\b([^>]*)>([\s\S]*?)<\/spine\s*>/i);
  for (const match of (spineMatch?.[2] ?? '').matchAll(/<itemref\b([^>]*?)\/?>/gi)) {
    const tag = match[1] ?? '';
    if (/\blinear\s*=\s*["']no["']/i.test(tag)) continue;
    const idref = attr(tag, 'idref');
    if (idref) spineIds.push(idref);
  }

  // Table of contents: EPUB3 nav document first, then EPUB2 NCX.
  let rawToc: RawToc[] = [];
  let tocBase = opfPath;
  const items = [...manifest.values()];
  const navItem = items.find((item) => item.properties.split(/\s+/).includes('nav'));
  const ncxId = attr(spineMatch?.[1] ?? '', 'toc');
  const ncxItem = (ncxId ? manifest.get(ncxId) : undefined)
    ?? items.find((item) => /application\/x-dtbncx\+xml/i.test(item.mediaType));
  if (navItem) {
    const navFile = files.get(navItem.href);
    if (navFile) {
      rawToc = parseNavToc(await navFile.async('string'));
      tocBase = navItem.href;
    }
  }
  if (rawToc.length === 0 && ncxItem) {
    const ncxFile = files.get(ncxItem.href);
    if (ncxFile) {
      rawToc = parseNcxToc(await ncxFile.async('string'));
      tocBase = ncxItem.href;
    }
  }

  type TocDraft = { label: string; href: string; anchor: string; depth: number };
  const tocDraft: TocDraft[] = [];
  for (const entry of rawToc) {
    const target = splitTarget(entry.src);
    if (!target.path && !target.anchor) continue;
    tocDraft.push({
      label: entry.label.trim() || 'Chapter',
      href: target.path ? resolvePath(tocBase, target.path) : tocBase,
      anchor: target.anchor,
      depth: entry.depth,
    });
  }

  const tocTitleByHref = new Map<string, string>();
  for (const entry of tocDraft) {
    if (!tocTitleByHref.has(entry.href)) tocTitleByHref.set(entry.href, entry.label);
  }

  // Inline only resources chapters actually reference.
  const resources: Record<string, string> = {};
  const resourceFor = async (zipPath: string): Promise<string> => {
    const cached = resources[zipPath];
    if (cached) return cached;
    const file = files.get(zipPath);
    if (!file) return '';
    const ext = zipPath.split('.').pop()?.toLowerCase() ?? '';
    const mime = MIME_BY_EXT[ext];
    if (!mime) return '';
    const url = `data:${mime};base64,${await file.async('base64')}`;
    resources[zipPath] = url;
    return url;
  };

  const chapters: Chapter[] = [];
  for (const idref of spineIds) {
    const item = manifest.get(idref);
    if (!item) continue;
    if (item.mediaType && !/html|xhtml|xml/i.test(item.mediaType)) continue;
    const file = files.get(item.href);
    if (!file) continue;
    const raw = await file.async('string');
    const html = await sanitizeChapter(raw, item.href, resourceFor);
    const isNav = item.properties.split(/\s+/).includes('nav');
    const stem = item.href.split('/').pop()?.replace(/\.(x?html?|xml)$/i, '') ?? '';
    const tocTitle = tocTitleByHref.get(item.href);
    const chapterTitle = tocTitle || fallbackChapterTitle(stem, isNav, raw);
    chapters.push({ title: chapterTitle, href: item.href, html, wordCount: countWords(html) });
  }

  if (chapters.length === 0) throw new Error('This EPUB has no readable chapters.');

  const toc: TocEntry[] = [];
  for (const entry of tocDraft) {
    const chapterIndex = chapters.findIndex((chapter) => chapter.href === entry.href);
    if (chapterIndex < 0) continue;
    toc.push({ ...entry, chapterIndex });
  }
  if (toc.length === 0) {
    chapters.forEach((chapter, index) => {
      toc.push({
        label: chapter.title,
        href: chapter.href,
        anchor: '',
        depth: 0,
        chapterIndex: index,
      });
    });
  }

  const coverItem = items.find((item) => item.properties.split(/\s+/).includes('cover-image'))
    ?? (() => {
      const metaTag = [...opfXml.matchAll(/<meta\b([^>]*?)\/?>/gi)]
        .map((match) => match[1] ?? '')
        .find((tag) => attr(tag, 'name').toLowerCase() === 'cover');
      const coverId = metaTag ? attr(metaTag, 'content') : '';
      return coverId ? manifest.get(coverId) : undefined;
    })()
    ?? items.find((item) => item.mediaType.startsWith('image/') && /cover/i.test(`${item.id} ${item.href}`));
  const cover = coverItem ? (await resourceFor(coverItem.href)) || null : null;

  return { title, author, chapters, toc, cover };
};

const isExternalUrl = (url: string): boolean => (
  url === '' || url.startsWith('#') || /^(data:|https?:|blob:|mailto:|tel:|javascript:)/i.test(url)
);

/**
 * Strip scripts, styles, embedded frames and inline event handlers from a
 * chapter, and inline referenced images/fonts as data URLs.
 */
export const sanitizeChapter = async (
  raw: string,
  baseFile: string,
  resolveResource: (zipPath: string) => Promise<string>,
): Promise<string> => {
  let html = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<link\b[^>]*>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object\s*>/gi, '')
    .replace(/<embed\b[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
    .replace(/\son\w+\s*=\s*[^\s>]+/gi, '')
    .replace(/\bjavascript:/gi, '')
    .replace(/<base\b[^>]*>/gi, '');

  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i)?.[1];
  if (body !== undefined) html = body;

  const urls = new Set<string>();
  const addUrl = (rawUrl: string): void => {
    const url = rawUrl.trim();
    if (isExternalUrl(url)) return;
    urls.add(url);
  };

  for (const match of html.matchAll(/<(?:img|image|source|video|audio|input|svg)\b[^>]*>/gi)) {
    const tag = match[0];
    for (const attrMatch of tag.matchAll(/\b(?:src|poster|xlink:href|href)\s*=\s*"([^"]*)"/gi)) addUrl(attrMatch[1] ?? '');
    for (const attrMatch of tag.matchAll(/\b(?:src|poster|xlink:href|href)\s*=\s*'([^']*)'/gi)) addUrl(attrMatch[1] ?? '');
    for (const setMatch of tag.matchAll(/\bsrcset\s*=\s*"([^"]*)"/gi)) {
      for (const part of (setMatch[1] ?? '').split(',')) addUrl((part.trim().split(/\s+/)[0] ?? ''));
    }
    for (const setMatch of tag.matchAll(/\bsrcset\s*=\s*'([^']*)'/gi)) {
      for (const part of (setMatch[1] ?? '').split(',')) addUrl((part.trim().split(/\s+/)[0] ?? ''));
    }
  }
  for (const match of html.matchAll(/url\(\s*['"]?([^)'"]+)['"]?\s*\)/gi)) {
    addUrl(match[1] ?? '');
  }

  const replacements = new Map<string, string>();
  for (const url of urls) {
    const dataUrl = await resolveResource(resolvePath(baseFile, url));
    if (dataUrl) replacements.set(url, dataUrl);
  }
  const ordered = [...replacements.entries()].sort((a, b) => b[0].length - a[0].length);
  for (const [url, dataUrl] of ordered) {
    html = html.split(url).join(dataUrl);
  }
  return html;
};
