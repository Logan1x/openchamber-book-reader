export type BookMeta = {
  id: string;
  title: string;
  author: string;
  fileName: string;
  size: number;
  addedAt: number;
};

export type BookProgress = {
  chapterIndex: number;
  /** Fraction scrolled through the chapter, 0..1. */
  fraction: number;
  /** Total chapters last time the book was parsed (for library percentages). */
  totalChapters?: number;
  /** Chapter title at the saved position, shown on the library row. */
  chapterTitle?: string;
  updatedAt: number;
};

export type LibraryState = {
  version: 1;
  books: BookMeta[];
  progress: Record<string, BookProgress>;
  lastBookId: string | null;
};

export const emptyLibrary = (): LibraryState => ({
  version: 1,
  books: [],
  progress: {},
  lastBookId: null,
});

/** Overall percent through the book (chapters weighted equally). */
export const overallPercent = (
  progress: BookProgress | undefined,
  totalChapters: number,
): number => {
  if (!progress || totalChapters <= 0) return 0;
  const done = Math.min(progress.chapterIndex, totalChapters);
  const frac = Math.min(1, Math.max(0, progress.fraction));
  return Math.round(((done + frac) / totalChapters) * 100);
};

/** A safe storage id: lowercase slug + short hash of the bytes, so the same file re-imported dedupes. */
export const bookIdFor = (fileName: string, hash: string): string => {
  const stem = fileName
    .replace(/\.epub$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const short = hash.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 10) || 'x';
  return `${stem || 'book'}-${short}`;
};

/** FNV-1a hash over sampled bytes — cheap dedupe key, not security. */
export const hashBytes = (bytes: Uint8Array): string => {
  let h = 0x811c9dc5;
  const step = Math.max(1, Math.floor(bytes.length / 4096));
  for (let i = 0; i < bytes.length; i += step) {
    h ^= bytes[i] ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= bytes.length;
  return h.toString(16).padStart(8, '0');
};
