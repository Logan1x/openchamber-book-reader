import { connectHost, HostRequestError } from '@openchamber/sdk';
import { applyHostReady } from '@openchamber/sdk/ui';
import { deleteBook, downloadBook, listBooks, uploadBook } from './client.ts';
import {
  bookIdFor,
  emptyLibrary,
  hashBytes,
  overallPercent,
  type BookMeta,
  type BookProgress,
  type LibraryState,
} from './domain/library.ts';
import { parseEpub, resolvePath, type ParsedBook, type TocEntry } from './domain/epub.ts';
import {
  clampFontSize,
  DEFAULT_SETTINGS,
  FONT_OPTIONS,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  fontStack,
  isReadingTheme,
  lineHeight,
  LINE_SPACING_OPTIONS,
  marginPad,
  MARGIN_OPTIONS,
  readingTimeLabel,
  sanitizeSettings,
  type FontChoice,
  type LineSpacing,
  type MarginChoice,
  type ReadingSettings,
  type ReadingTheme,
} from './domain/settings.ts';
import { injectStyles } from './styles.ts';

const LIBRARY_KEY = 'library';
const SETTINGS_KEYS = {
  fontSize: 'font-size',
  theme: 'reading-theme',
  font: 'font-family',
  lineSpacing: 'line-spacing',
  margin: 'page-margin',
} as const;
const THEMES: Array<{ value: ReadingTheme; label: string }> = [
  { value: 'paper', label: 'Paper' },
  { value: 'sepia', label: 'Sepia' },
  { value: 'dark', label: 'Dark' },
];

type SheetKind = 'toc' | 'type' | null;
type SavedSpot = { chapterIndex: number; fraction: number };
type PendingLocation = { chapterIndex: number; fraction?: number; anchor?: string };

type State = {
  loadingLibrary: boolean;
  importing: boolean;
  opening: BookMeta | null;
  error: string | null;
  library: LibraryState;
  covers: Record<string, string>;
  book: BookMeta | null;
  parsed: ParsedBook | null;
  chapterIndex: number;
  currentTocIndex: number | null;
  settings: ReadingSettings;
  sheet: SheetKind;
  confirmingDeleteId: string | null;
  pendingLocation: PendingLocation | null;
  backStack: SavedSpot[];
};

type IconName = 'chevron-left' | 'chevron-right' | 'list' | 'close' | 'trash' | 'return' | 'book';

const ICONS: Record<IconName, string> = {
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.6" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="3.6" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="3.6" cy="18" r="1" fill="currentColor" stroke="none"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  trash: '<path d="M3 6h18M8 6V4.5A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.5V6M18.5 6l-.9 13.1a2 2 0 0 1-2 1.9H8.4a2 2 0 0 1-2-1.9L5.5 6"/><path d="M10 10.5v6M14 10.5v6"/>',
  return: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  book: '<path d="M12 6.5C10.8 5.4 9.1 5 6.8 5v13.5c2.3 0 4 .4 5.2 1.5 1.2-1.1 2.9-1.5 5.2-1.5V5c-2.3 0-4 .4-5.2 1.5z"/><path d="M12 6.5v13.5"/>',
};

const iconMarkup = (name: IconName, size: number): string => (
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`
);

type Ui = {
  panelRoot: HTMLDivElement;
  banner: HTMLDivElement;
  libraryView: HTMLElement;
  importBtn: HTMLButtonElement;
  fileInput: HTMLInputElement;
  booksEl: HTMLDivElement;
  readerView: HTMLElement;
  progressFill: HTMLElement;
  backBtn: HTMLButtonElement;
  readerBookEl: HTMLSpanElement;
  readerChapterEl: HTMLSpanElement;
  contentsBtn: HTMLButtonElement;
  typeBtn: HTMLButtonElement;
  scrollEl: HTMLDivElement;
  readerFoot: HTMLElement;
  prevPageBtn: HTMLButtonElement;
  nextPageBtn: HTMLButtonElement;
  statusEl: HTMLSpanElement;
  returnPill: HTMLButtonElement;
  scrim: HTMLDivElement;
  tocSheet: HTMLElement;
  tocCloseBtn: HTMLButtonElement;
  tocSummary: HTMLParagraphElement;
  tocList: HTMLDivElement;
  typeSheet: HTMLElement;
  typeCloseBtn: HTMLButtonElement;
  themeBtns: HTMLButtonElement[];
  fontBtns: HTMLButtonElement[];
  sizeSlider: HTMLInputElement;
  fontDownBtn: HTMLButtonElement;
  fontUpBtn: HTMLButtonElement;
  lineBtns: HTMLButtonElement[];
  marginBtns: HTMLButtonElement[];
  resetBtn: HTMLButtonElement;
};

const host = connectHost();
const root = document.querySelector<HTMLElement>('#root');
if (!root) throw new Error('Missing #root element.');

injectStyles();

let ui!: Ui;
let mounted = false;
let loadSeq = 0;
let librarySaveTimer: ReturnType<typeof setTimeout> | null = null;
let settingsSaveTimer: ReturnType<typeof setTimeout> | null = null;
let scrollRaf = 0;
let labelSeq = 0;
let sheetTrigger: HTMLElement | null = null;
let deleteConfirmTimer: ReturnType<typeof setTimeout> | null = null;

const state: State = {
  loadingLibrary: true,
  importing: false,
  opening: null,
  error: null,
  library: emptyLibrary(),
  covers: {},
  book: null,
  parsed: null,
  chapterIndex: 0,
  currentTocIndex: null,
  settings: { ...DEFAULT_SETTINGS },
  sheet: null,
  confirmingDeleteId: null,
  pendingLocation: null,
  backStack: [],
};

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrollBehavior = (): ScrollBehavior => (reducedMotion() ? 'auto' : 'smooth');

const describeError = (error: unknown): string => {
  if (error instanceof HostRequestError) {
    switch (error.code) {
      case 'NO_SERVICE':
        return 'The library service is not available. Reopen the panel, or reinstall the extension to reset it.';
      case 'FILE_TOO_LARGE':
        return 'That book is larger than 64 MB, the most one import can carry.';
      case 'RESPONSE_TOO_LARGE':
        return 'That book is too large to load into the reader.';
      case 'DISCONNECTED':
        return 'OpenChamber is not reachable right now. Reopen this panel.';
      case 'HOST_TIMEOUT':
        return 'OpenChamber took too long to answer. Try again.';
      case 'HOST_UNAVAILABLE':
        return 'OpenChamber is not reachable right now. Reopen this panel.';
      default:
        return error.message.trim() || 'Something went wrong. Try again.';
    }
  }
  return error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.';
};

const isReadingView = (): boolean => Boolean((state.book && state.parsed) || state.opening);

// ---------------------------------------------------------------- storage

const loadStored = async (): Promise<void> => {
  try {
    const [libRaw, fontRaw, themeRaw, familyRaw, spacingRaw, marginRaw] = await Promise.all([
      host.storage.get(LIBRARY_KEY),
      host.storage.get(SETTINGS_KEYS.fontSize),
      host.storage.get(SETTINGS_KEYS.theme),
      host.storage.get(SETTINGS_KEYS.font),
      host.storage.get(SETTINGS_KEYS.lineSpacing),
      host.storage.get(SETTINGS_KEYS.margin),
    ]);
    if (libRaw && typeof libRaw === 'object') {
      const raw = libRaw as Partial<LibraryState>;
      state.library = {
        version: 1,
        books: Array.isArray(raw.books) ? raw.books.filter((book) => book && typeof book.id === 'string') : [],
        progress: raw.progress && typeof raw.progress === 'object'
          ? raw.progress as Record<string, BookProgress>
          : {},
        lastBookId: typeof raw.lastBookId === 'string' ? raw.lastBookId : null,
      };
    }
    state.settings = sanitizeSettings({
      fontSize: typeof fontRaw === 'number' ? fontRaw : undefined,
      theme: isReadingTheme(themeRaw) ? themeRaw : undefined,
      font: familyRaw,
      lineSpacing: spacingRaw,
      margin: marginRaw,
    });
    const covers = await Promise.all(state.library.books.map(async (book) => {
      try {
        const value = await host.storage.get(`cover:${book.id}`);
        return typeof value === 'string' && value.startsWith('data:image/')
          ? [book.id, value] as const
          : null;
      } catch {
        return null;
      }
    }));
    for (const entry of covers) {
      if (entry) state.covers[entry[0]] = entry[1];
    }
  } catch { /* preferences fail soft */ }
};

const persistLibrary = (): void => {
  if (librarySaveTimer) clearTimeout(librarySaveTimer);
  librarySaveTimer = setTimeout(() => {
    librarySaveTimer = null;
    void host.storage.set(LIBRARY_KEY, state.library).catch(() => undefined);
  }, 300);
};

const saveLibraryNow = (): void => {
  if (librarySaveTimer) {
    clearTimeout(librarySaveTimer);
    librarySaveTimer = null;
  }
  if (mounted) void host.storage.set(LIBRARY_KEY, state.library).catch(() => undefined);
};

const writeSettings = (): void => {
  if (!mounted) return;
  const s = state.settings;
  void Promise.all([
    host.storage.set(SETTINGS_KEYS.fontSize, s.fontSize),
    host.storage.set(SETTINGS_KEYS.theme, s.theme),
    host.storage.set(SETTINGS_KEYS.font, s.font),
    host.storage.set(SETTINGS_KEYS.lineSpacing, s.lineSpacing),
    host.storage.set(SETTINGS_KEYS.margin, s.margin),
  ]).catch(() => undefined);
};

const persistSettings = (): void => {
  if (settingsSaveTimer) clearTimeout(settingsSaveTimer);
  settingsSaveTimer = setTimeout(() => {
    settingsSaveTimer = null;
    writeSettings();
  }, 220);
};

// ---------------------------------------------------------------- covers

const coverPalette = (id: string): number => {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (Math.imul(hash, 31) + id.charCodeAt(i)) >>> 0;
  return hash % 6;
};

const coverInitials = (title: string): string => {
  const words = title.trim().split(/\s+/).filter((word) => /[A-Za-z0-9]/.test(word));
  const meaningful = words.filter((word) => !/^(the|a|an|of|and|to|in)$/i.test(word));
  const picked = meaningful.length > 0 ? meaningful : words;
  if (picked.length === 0) return '?';
  if (picked.length === 1) return picked[0]!.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  return `${picked[0]![0] ?? ''}${picked[1]![0] ?? ''}`.toUpperCase();
};

const buildCover = (book: BookMeta): HTMLSpanElement => {
  const cover = el('span', 'br-book-cover');
  const dataUrl = state.covers[book.id];
  if (dataUrl) {
    const img = el('img');
    img.src = dataUrl;
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    cover.append(img);
    return cover;
  }
  const fallback = el('span', 'br-cover-fallback', coverInitials(book.title || book.fileName));
  fallback.dataset.palette = String(coverPalette(book.id));
  cover.append(fallback);
  return cover;
};

const makeCoverThumb = (dataUrl: string): Promise<string | null> => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => {
    try {
      if (!img.width || !img.height) {
        resolve(null);
        return;
      }
      const scale = Math.min(150 / img.width, 220 / img.height);
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);
      for (const quality of [0.72, 0.58, 0.45]) {
        const thumb = canvas.toDataURL('image/jpeg', quality);
        if (thumb.length <= 55_000) {
          resolve(thumb);
          return;
        }
      }
      resolve(null);
    } catch {
      resolve(null);
    }
  };
  img.onerror = () => resolve(null);
  img.src = dataUrl;
});

const ingestCover = async (bookId: string, dataUrl: string): Promise<void> => {
  if (!dataUrl || state.covers[bookId]) return;
  const thumb = await makeCoverThumb(dataUrl);
  if (!thumb) return;
  state.covers[bookId] = thumb;
  void host.storage.set(`cover:${bookId}`, thumb).catch(() => undefined);
  if (!isReadingView()) renderBooks();
};

// ---------------------------------------------------------------- library

const syncBooks = async (): Promise<void> => {
  const books = await listBooks(host);
  const localById = new Map(state.library.books.map((book) => [book.id, book]));
  state.library.books = books.map((book) => {
    const local = localById.get(book.id);
    return {
      ...book,
      title: local?.title?.trim() || book.title,
      author: local?.author?.trim() || book.author,
    };
  });
  const ids = new Set(books.map((book) => book.id));
  for (const id of Object.keys(state.library.progress)) {
    if (!ids.has(id)) delete state.library.progress[id];
  }
  if (state.library.lastBookId && !ids.has(state.library.lastBookId)) {
    state.library.lastBookId = null;
  }
  persistLibrary();
};

const refreshLibrary = async (): Promise<void> => {
  const seq = ++loadSeq;
  state.loadingLibrary = true;
  state.error = null;
  renderAll();
  try {
    await syncBooks();
    if (seq !== loadSeq) return;
    state.loadingLibrary = false;
    renderAll();
  } catch (error) {
    if (seq !== loadSeq) return;
    state.loadingLibrary = false;
    state.error = describeError(error);
    renderAll();
  }
};

const importFiles = async (files: FileList | File[]): Promise<void> => {
  const list = [...files].filter((file) => /\.epub$/i.test(file.name));
  if (list.length === 0) {
    state.error = 'Pick an .epub file to add it to your library.';
    renderBanner();
    return;
  }
  if (state.importing) return;
  state.importing = true;
  state.error = null;
  renderAll();
  try {
    for (const file of list) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const id = bookIdFor(file.name, hashBytes(bytes));
        if (state.library.books.some((book) => book.id === id)) continue;
        const parsed = await parseEpub(bytes);
        const uploaded = await uploadBook(host, bytes, file.name, {
          title: parsed.title,
          author: parsed.author,
        });
        const book: BookMeta = {
          ...uploaded,
          title: parsed.title || uploaded.title,
          author: parsed.author || uploaded.author,
        };
        state.library.books = [book, ...state.library.books.filter((item) => item.id !== book.id)];
        await syncBooks();
        if (parsed.cover) await ingestCover(book.id, parsed.cover);
        persistLibrary();
        renderAll();
      } catch (error) {
        state.error = `Couldn't import "${file.name}": ${describeError(error)}`;
        renderBanner();
      }
    }
    await syncBooks();
  } catch (error) {
    state.error = describeError(error);
  } finally {
    state.importing = false;
    renderAll();
  }
};

const deleteBookById = async (id: string): Promise<void> => {
  try {
    await deleteBook(host, id);
    state.library.books = state.library.books.filter((book) => book.id !== id);
    delete state.library.progress[id];
    if (state.library.lastBookId === id) state.library.lastBookId = null;
    delete state.covers[id];
    void host.storage.delete(`cover:${id}`).catch(() => undefined);
    if (deleteConfirmTimer) {
      clearTimeout(deleteConfirmTimer);
      deleteConfirmTimer = null;
    }
    state.confirmingDeleteId = null;
    state.error = null;
    persistLibrary();
    renderAll();
  } catch (error) {
    state.confirmingDeleteId = null;
    state.error = describeError(error);
    renderAll();
  }
};

// ---------------------------------------------------------------- reading

const currentFraction = (): number => {
  if (!ui?.scrollEl) return 0;
  const scroller = ui.scrollEl;
  const max = scroller.scrollHeight - scroller.clientHeight;
  if (max <= 0) return 1;
  return Math.min(1, Math.max(0, scroller.scrollTop / max));
};

const recordProgress = (): void => {
  if (!state.book || !state.parsed || !state.book.id) return;
  state.library.progress[state.book.id] = {
    chapterIndex: state.chapterIndex,
    fraction: currentFraction(),
    totalChapters: state.parsed.chapters.length,
    chapterTitle: state.parsed.chapters[state.chapterIndex]?.title,
    updatedAt: Date.now(),
  };
  state.library.lastBookId = state.book.id;
  persistLibrary();
};

const findTocIndex = (chapterIndex: number, anchor: string): number | null => {
  if (!state.parsed) return null;
  const toc = state.parsed.toc;
  if (anchor) {
    const exact = toc.findIndex((entry) => entry.chapterIndex === chapterIndex && entry.anchor === anchor);
    if (exact >= 0) return exact;
  }
  const plain = toc.findIndex((entry) => entry.chapterIndex === chapterIndex && entry.anchor === '');
  if (plain >= 0) return plain;
  const any = toc.findIndex((entry) => entry.chapterIndex === chapterIndex);
  return any >= 0 ? any : null;
};

const applyReaderVars = (): void => {
  if (!ui) return;
  const settings = state.settings;
  ui.readerView.dataset.theme = settings.theme;
  ui.readerView.style.setProperty('--rd-size', `${settings.fontSize}px`);
  ui.readerView.style.setProperty('--rd-leading', String(lineHeight(settings.lineSpacing)));
  ui.readerView.style.setProperty('--rd-font', fontStack(settings.font));
  ui.readerView.style.setProperty('--rd-pad', `${marginPad(settings.margin)}px`);
};

const setScrollInstant = (top: number): void => {
  ui.scrollEl.style.scrollBehavior = 'auto';
  ui.scrollEl.scrollTop = Math.max(0, top);
  ui.scrollEl.style.scrollBehavior = '';
};

const findAnchor = (anchor: string): HTMLElement | null => {
  if (!anchor) return null;
  for (const node of ui.scrollEl.querySelectorAll<HTMLElement>('[id], [name]')) {
    if (node.id === anchor || node.getAttribute('name') === anchor) return node;
  }
  return null;
};

const anchorTop = (target: HTMLElement): number => (
  target.getBoundingClientRect().top - ui.scrollEl.getBoundingClientRect().top + ui.scrollEl.scrollTop - 14
);

const scrollToAnchor = (anchor: string, smooth: boolean): boolean => {
  const target = findAnchor(anchor);
  if (!target) return false;
  const top = Math.max(0, anchorTop(target));
  if (smooth && !reducedMotion()) {
    ui.scrollEl.scrollTo({ top, behavior: 'smooth' });
  } else {
    setScrollInstant(top);
  }
  return true;
};

const restoreLocation = (): void => {
  const pending = state.pendingLocation;
  state.pendingLocation = null;
  const apply = (): void => {
    if (pending?.anchor) {
      const target = findAnchor(pending.anchor);
      if (target) {
        setScrollInstant(anchorTop(target));
        return;
      }
    }
    const scroller = ui.scrollEl;
    const max = scroller.scrollHeight - scroller.clientHeight;
    const fraction = pending?.fraction ?? 0;
    setScrollInstant(max > 0 ? max * Math.min(1, Math.max(0, fraction)) : 0);
  };
  apply();
  requestAnimationFrame(() => {
    apply();
    updateProgressUi();
    recordProgress();
  });
};

const restoreFraction = (fraction: number): void => {
  const scroller = ui.scrollEl;
  const max = scroller.scrollHeight - scroller.clientHeight;
  if (max <= 0) return;
  setScrollInstant(max * Math.min(1, Math.max(0, fraction)));
};

const navigateToChapter = (
  index: number,
  options: { anchor?: string; fraction?: number; tocIndex?: number | null; recordCurrent?: boolean } = {},
): void => {
  if (!state.parsed) return;
  if (index < 0 || index >= state.parsed.chapters.length) return;
  if (options.recordCurrent !== false) recordProgress();
  state.chapterIndex = index;
  state.currentTocIndex = options.tocIndex !== undefined
    ? options.tocIndex
    : findTocIndex(index, options.anchor ?? '');
  state.pendingLocation = {
    chapterIndex: index,
    anchor: options.anchor,
    fraction: options.fraction,
  };
  renderReader();
};

const openBook = async (book: BookMeta): Promise<void> => {
  const seq = ++loadSeq;
  closeSheet({ restoreFocus: false });
  state.error = null;
  state.opening = book;
  state.backStack = [];
  state.currentTocIndex = null;
  state.sheet = null;
  renderAll();
  try {
    const bytes = await downloadBook(host, book.id);
    const parsed = await parseEpub(bytes);
    if (seq !== loadSeq) return;
    const updated: BookMeta = {
      ...book,
      title: parsed.title || book.title,
      author: parsed.author || book.author,
    };
    state.library.books = state.library.books.map((item) => (
      item.id === book.id ? { ...item, title: updated.title, author: updated.author } : item
    ));
    state.library.lastBookId = book.id;
    state.opening = null;
    state.book = updated;
    state.parsed = parsed;
    const saved = state.library.progress[book.id];
    state.chapterIndex = saved
      ? Math.max(0, Math.min(parsed.chapters.length - 1, saved.chapterIndex))
      : 0;
    state.pendingLocation = saved
      ? { chapterIndex: state.chapterIndex, fraction: saved.fraction }
      : { chapterIndex: state.chapterIndex, fraction: 0 };
    state.currentTocIndex = findTocIndex(state.chapterIndex, '');
    persistLibrary();
    if (parsed.cover && !state.covers[book.id]) void ingestCover(book.id, parsed.cover);
    renderAll();
  } catch (error) {
    if (seq !== loadSeq) return;
    state.opening = null;
    state.book = null;
    state.parsed = null;
    state.error = describeError(error);
    renderAll();
  }
};

const closeBook = (): void => {
  closeSheet({ restoreFocus: false });
  if (state.book && state.parsed) recordProgress();
  saveLibraryNow();
  loadSeq += 1;
  state.book = null;
  state.parsed = null;
  state.opening = null;
  state.chapterIndex = 0;
  state.currentTocIndex = null;
  state.pendingLocation = null;
  state.backStack = [];
  renderAll();
};

const turnPage = (direction: 1 | -1): void => {
  if (!state.book || !state.parsed) return;
  const scroller = ui.scrollEl;
  const total = state.parsed.chapters.length;
  const max = scroller.scrollHeight - scroller.clientHeight;
  const viewport = Math.max(160, Math.round(scroller.clientHeight * 0.86));
  if (direction > 0) {
    if (scroller.scrollTop >= max - 3) {
      if (state.chapterIndex < total - 1) navigateToChapter(state.chapterIndex + 1);
    } else {
      scroller.scrollBy({ top: Math.min(viewport, max - scroller.scrollTop), behavior: scrollBehavior() });
    }
  } else if (scroller.scrollTop <= 3) {
    if (state.chapterIndex > 0) {
      navigateToChapter(state.chapterIndex - 1, { fraction: 1 });
    }
  } else {
    scroller.scrollBy({ top: -Math.min(viewport, scroller.scrollTop), behavior: scrollBehavior() });
  }
};

const splitHref = (href: string): { path: string; anchor: string } => {
  const hashIndex = href.indexOf('#');
  const pathPart = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const anchorRaw = hashIndex >= 0 ? href.slice(hashIndex + 1) : '';
  let anchor = anchorRaw;
  try {
    anchor = decodeURIComponent(anchorRaw);
  } catch { /* keep raw */ }
  return { path: (pathPart.split('?')[0] ?? ''), anchor };
};

const pushBackSpot = (): void => {
  state.backStack.push({ chapterIndex: state.chapterIndex, fraction: currentFraction() });
  if (state.backStack.length > 20) state.backStack.shift();
};

const handleInBookLink = (href: string): void => {
  if (!state.parsed || !state.book) return;
  const chapter = state.parsed.chapters[state.chapterIndex];
  if (!chapter) return;
  const trimmed = href.trim();
  if (!trimmed) return;
  if (/^https?:/i.test(trimmed)) {
    void host.openUrl(trimmed).catch(() => undefined);
    return;
  }
  if (/^(mailto:|tel:|javascript:|data:|blob:)/i.test(trimmed)) return;
  const { path, anchor } = splitHref(trimmed);
  const targetHref = path ? resolvePath(chapter.href, path) : chapter.href;
  let targetIndex = state.parsed.chapters.findIndex((item) => item.href === targetHref);
  if (targetIndex < 0) {
    targetIndex = state.parsed.chapters.findIndex((item) => item.href.toLowerCase() === targetHref.toLowerCase());
  }
  if (targetIndex < 0) return;

  if (targetIndex === state.chapterIndex) {
    if (!anchor) {
      pushBackSpot();
      ui.returnPill.hidden = false;
      ui.scrollEl.scrollTo({ top: 0, behavior: scrollBehavior() });
      return;
    }
    pushBackSpot();
    ui.returnPill.hidden = false;
    state.currentTocIndex = findTocIndex(targetIndex, anchor);
    scrollToAnchor(anchor, true);
    recordProgress();
    updateProgressUi();
    return;
  }
  pushBackSpot();
  ui.returnPill.hidden = false;
  navigateToChapter(targetIndex, { anchor: anchor || undefined, tocIndex: findTocIndex(targetIndex, anchor) });
};

const returnToPrevious = (): void => {
  if (!state.parsed || state.backStack.length === 0) return;
  const previous = state.backStack.pop()!;
  navigateToChapter(previous.chapterIndex, { fraction: previous.fraction });
  ui.returnPill.hidden = state.backStack.length === 0;
  ui.scrollEl.focus({ preventScroll: true });
};

// ---------------------------------------------------------------- sheets

const openSheet = (kind: Exclude<SheetKind, null>): void => {
  if (!ui) return;
  sheetTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  state.sheet = kind;
  ui.tocSheet.hidden = kind !== 'toc';
  ui.typeSheet.hidden = kind !== 'type';
  ui.scrim.hidden = false;
  ui.contentsBtn.setAttribute('aria-expanded', String(kind === 'toc'));
  ui.typeBtn.setAttribute('aria-expanded', String(kind === 'type'));
  if (kind === 'toc') {
    renderTocSheet();
    requestAnimationFrame(() => {
      const current = ui.tocList.querySelector<HTMLElement>('[aria-current="true"]');
      if (current) current.scrollIntoView({ block: 'center' });
      ui.tocCloseBtn.focus({ preventScroll: true });
    });
  } else {
    updateTypeControls();
    requestAnimationFrame(() => ui.typeCloseBtn.focus({ preventScroll: true }));
  }
};

const closeSheet = (options: { restoreFocus?: boolean } = {}): void => {
  if (!ui || state.sheet === null) return;
  state.sheet = null;
  ui.tocSheet.hidden = true;
  ui.typeSheet.hidden = true;
  ui.scrim.hidden = true;
  ui.contentsBtn.setAttribute('aria-expanded', 'false');
  ui.typeBtn.setAttribute('aria-expanded', 'false');
  const trigger = sheetTrigger;
  sheetTrigger = null;
  if (options.restoreFocus !== false && trigger?.isConnected) {
    trigger.focus({ preventScroll: true });
  }
};

const renderTocSheet = (): void => {
  if (!state.parsed) return;
  const total = state.parsed.chapters.length;
  const overall = Math.round(((state.chapterIndex + currentFraction()) / total) * 100);
  ui.tocSummary.textContent = `${overall}% through · Chapter ${state.chapterIndex + 1} of ${total}`;
  ui.tocList.replaceChildren();
  state.parsed.toc.forEach((entry: TocEntry, index: number) => {
    const item = el('button', 'br-toc-item', entry.label);
    item.type = 'button';
    item.style.paddingLeft = `${10 + entry.depth * 14}px`;
    if (index === state.currentTocIndex) item.setAttribute('aria-current', 'true');
    item.addEventListener('click', () => {
      closeSheet({ restoreFocus: false });
      navigateToChapter(entry.chapterIndex, {
        anchor: entry.anchor || undefined,
        tocIndex: index,
      });
      ui.scrollEl.focus({ preventScroll: true });
    });
    ui.tocList.append(item);
  });
};

const updateTypeControls = (): void => {
  if (!ui) return;
  const s = state.settings;
  for (const btn of ui.themeBtns) {
    const selected = btn.dataset.value === s.theme;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', String(selected));
  }
  for (const btn of ui.fontBtns) {
    const selected = btn.dataset.value === s.font;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', String(selected));
  }
  for (const btn of ui.lineBtns) {
    const selected = btn.dataset.value === s.lineSpacing;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', String(selected));
  }
  for (const btn of ui.marginBtns) {
    const selected = btn.dataset.value === s.margin;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', String(selected));
  }
  ui.sizeSlider.value = String(s.fontSize);
  ui.sizeSlider.setAttribute('aria-valuetext', `${s.fontSize} pixels`);
  ui.fontDownBtn.disabled = s.fontSize <= FONT_SIZE_MIN;
  ui.fontUpBtn.disabled = s.fontSize >= FONT_SIZE_MAX;
};

const updateSettings = (
  mutate: (current: ReadingSettings) => ReadingSettings,
): void => {
  const fraction = state.book && state.parsed ? currentFraction() : 0;
  state.settings = sanitizeSettings(mutate(state.settings));
  applyReaderVars();
  updateTypeControls();
  persistSettings();
  if (state.book && state.parsed) {
    requestAnimationFrame(() => {
      restoreFraction(fraction);
      updateProgressUi();
      recordProgress();
    });
  }
};

const trapSheetTab = (event: KeyboardEvent): void => {
  if (!state.sheet) return;
  const sheet = state.sheet === 'toc' ? ui.tocSheet : ui.typeSheet;
  const focusable = [...sheet.querySelectorAll<HTMLElement>(
    'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])',
  )];
  if (focusable.length === 0) {
    event.preventDefault();
    return;
  }
  const first = focusable[0]!;
  const last = focusable[focusable.length - 1]!;
  const active = document.activeElement as HTMLElement | null;
  if (event.shiftKey) {
    if (!active || active === first || !sheet.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (!active || active === last || !sheet.contains(active)) {
    event.preventDefault();
    first.focus();
  }
};

// ---------------------------------------------------------------- build UI

const buttonIcon = (name: IconName, label: string, size = 20): HTMLButtonElement => {
  const button = el('button', 'br-icon-btn');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.innerHTML = iconMarkup(name, size);
  return button;
};

const typeGroup = (labelText: string, control: HTMLElement): HTMLElement => {
  const group = el('section', 'br-type-group');
  const label = el('div', 'br-type-label', labelText);
  labelSeq += 1;
  label.id = `br-type-label-${labelSeq}`;
  control.setAttribute('role', 'group');
  control.setAttribute('aria-labelledby', label.id);
  group.append(label, control);
  return group;
};

const buildUi = (): Ui => {
  const panel = el('div', 'br-panel');
  const banner = el('div', 'br-banner');
  banner.hidden = true;
  banner.setAttribute('role', 'alert');

  const main = el('main', 'br-main');

  // Library
  const libraryView = el('section', 'br-library');
  const libHead = el('header', 'br-lib-head');
  const libTitle = el('h1', 'br-lib-title', 'Library');
  const importBtn = el('button', 'br-btn br-btn-primary br-btn-sm', 'Import');
  importBtn.type = 'button';
  const fileInput = el('input', 'br-sr-only');
  fileInput.type = 'file';
  fileInput.accept = '.epub,application/epub+zip';
  fileInput.multiple = true;
  libHead.append(libTitle, importBtn, fileInput);
  const booksEl = el('div', 'br-books');
  booksEl.setAttribute('aria-label', 'Library');
  libraryView.append(libHead, booksEl);

  // Reader
  const readerView = el('section', 'br-reader');
  readerView.hidden = true;
  readerView.dataset.theme = state.settings.theme;
  readerView.setAttribute('aria-label', 'Reader');

  const progressTrack = el('div', 'br-reader-progress');
  const progressFill = el('span', 'br-progress-fill');
  progressTrack.append(progressFill);

  const readerTop = el('header', 'br-reader-top');
  const backBtn = buttonIcon('chevron-left', 'Back to library');
  const heading = el('div', 'br-reader-heading');
  const readerBookEl = el('span', 'br-reader-book');
  const readerChapterEl = el('span', 'br-reader-chapter');
  heading.append(readerBookEl, readerChapterEl);

  const readerTools = el('div', 'br-reader-tools');
  const contentsBtn = buttonIcon('list', 'Contents');
  contentsBtn.setAttribute('aria-haspopup', 'dialog');
  contentsBtn.setAttribute('aria-expanded', 'false');
  contentsBtn.setAttribute('aria-controls', 'br-toc-sheet');
  const typeBtn = el('button', 'br-icon-btn br-aa', 'Aa');
  typeBtn.type = 'button';
  typeBtn.setAttribute('aria-label', 'Reading settings');
  typeBtn.title = 'Reading settings';
  typeBtn.setAttribute('aria-haspopup', 'dialog');
  typeBtn.setAttribute('aria-expanded', 'false');
  typeBtn.setAttribute('aria-controls', 'br-type-sheet');
  readerTools.append(contentsBtn, typeBtn);
  readerTop.append(backBtn, heading, readerTools);

  const scrollEl = el('div', 'br-reader-scroll');
  scrollEl.tabIndex = 0;
  scrollEl.setAttribute('aria-label', 'Book content');

  const readerFoot = el('footer', 'br-reader-foot');
  const prevPageBtn = el('button', 'br-page-btn');
  prevPageBtn.type = 'button';
  prevPageBtn.setAttribute('aria-label', 'Previous page');
  prevPageBtn.title = 'Previous page';
  prevPageBtn.innerHTML = iconMarkup('chevron-left', 20);
  const nextPageBtn = el('button', 'br-page-btn');
  nextPageBtn.type = 'button';
  nextPageBtn.setAttribute('aria-label', 'Next page');
  nextPageBtn.title = 'Next page';
  nextPageBtn.innerHTML = iconMarkup('chevron-right', 20);
  const statusEl = el('span', 'br-reader-status');
  readerFoot.append(prevPageBtn, statusEl, nextPageBtn);

  const returnPill = el('button', 'br-return');
  returnPill.type = 'button';
  returnPill.hidden = true;
  returnPill.setAttribute('aria-label', 'Back to previous page');
  returnPill.title = 'Back to previous page';
  returnPill.innerHTML = `${iconMarkup('return', 15)}<span>Back</span>`;

  const scrim = el('div', 'br-scrim');
  scrim.hidden = true;

  // Contents drawer
  const tocSheet = el('aside', 'br-toc-sheet');
  tocSheet.id = 'br-toc-sheet';
  tocSheet.hidden = true;
  tocSheet.setAttribute('role', 'dialog');
  tocSheet.setAttribute('aria-modal', 'true');
  tocSheet.setAttribute('aria-labelledby', 'br-toc-title');
  const tocHead = el('div', 'br-sheet-head');
  const tocHeading = el('div', 'br-sheet-heading');
  const tocTitle = el('h2', 'br-sheet-title', 'Contents');
  tocTitle.id = 'br-toc-title';
  const tocSummary = el('p', 'br-sheet-sub');
  tocHeading.append(tocTitle, tocSummary);
  const tocCloseBtn = buttonIcon('close', 'Close contents', 18);
  tocHead.append(tocHeading, tocCloseBtn);
  const tocList = el('div', 'br-toc-list');
  tocSheet.append(tocHead, tocList);

  // Reading settings sheet (Aa)
  const typeSheet = el('section', 'br-type-sheet');
  typeSheet.id = 'br-type-sheet';
  typeSheet.hidden = true;
  typeSheet.setAttribute('role', 'dialog');
  typeSheet.setAttribute('aria-modal', 'true');
  typeSheet.setAttribute('aria-labelledby', 'br-type-title');
  const typeHead = el('div', 'br-sheet-head');
  const typeTitle = el('h2', 'br-sheet-title', 'Reading settings');
  typeTitle.id = 'br-type-title';
  typeHead.append(typeTitle, buttonIcon('close', 'Close reading settings', 18));
  const typeCloseBtn = typeHead.lastElementChild as HTMLButtonElement;

  const typeBody = el('div', 'br-type-body');

  const themeRow = el('div', 'br-theme-row');
  const themeBtns: HTMLButtonElement[] = [];
  for (const theme of THEMES) {
    const btn = el('button', 'br-theme-btn');
    btn.type = 'button';
    btn.dataset.value = theme.value;
    btn.setAttribute('aria-pressed', 'false');
    const swatch = el('span', 'br-swatch');
    swatch.dataset.swatch = theme.value;
    btn.append(swatch, el('span', undefined, theme.label));
    themeBtns.push(btn);
    themeRow.append(btn);
  }

  const fontGrid = el('div', 'br-font-grid');
  const fontBtns: HTMLButtonElement[] = [];
  for (const option of FONT_OPTIONS) {
    const btn = el('button', 'br-font-btn', option.label);
    btn.type = 'button';
    btn.dataset.value = option.value;
    btn.style.fontFamily = option.stack;
    btn.setAttribute('aria-pressed', 'false');
    fontBtns.push(btn);
    fontGrid.append(btn);
  }

  const sizeRow = el('div', 'br-size-row');
  const fontDownBtn = el('button', 'br-size-btn', 'A−');
  fontDownBtn.type = 'button';
  fontDownBtn.setAttribute('aria-label', 'Decrease text size');
  fontDownBtn.title = 'Decrease text size';
  const sizeSlider = el('input', 'br-size-slider');
  sizeSlider.type = 'range';
  sizeSlider.min = String(FONT_SIZE_MIN);
  sizeSlider.max = String(FONT_SIZE_MAX);
  sizeSlider.step = '1';
  sizeSlider.setAttribute('aria-label', 'Text size');
  const fontUpBtn = el('button', 'br-size-btn', 'A+');
  fontUpBtn.type = 'button';
  fontUpBtn.setAttribute('aria-label', 'Increase text size');
  fontUpBtn.title = 'Increase text size';
  sizeRow.append(fontDownBtn, sizeSlider, fontUpBtn);

  const lineSeg = el('div', 'br-seg');
  const lineBtns: HTMLButtonElement[] = [];
  for (const option of LINE_SPACING_OPTIONS) {
    const btn = el('button', 'br-seg-btn', option.label);
    btn.type = 'button';
    btn.dataset.value = option.value;
    btn.setAttribute('aria-pressed', 'false');
    lineBtns.push(btn);
    lineSeg.append(btn);
  }

  const marginSeg = el('div', 'br-seg');
  const marginBtns: HTMLButtonElement[] = [];
  for (const option of MARGIN_OPTIONS) {
    const btn = el('button', 'br-seg-btn', option.label);
    btn.type = 'button';
    btn.dataset.value = option.value;
    btn.setAttribute('aria-pressed', 'false');
    marginBtns.push(btn);
    marginSeg.append(btn);
  }

  const typeFoot = el('div', 'br-type-foot');
  const resetBtn = el('button', 'br-type-reset', 'Reset typography');
  resetBtn.type = 'button';
  typeFoot.append(resetBtn);

  typeBody.append(
    typeGroup('Theme', themeRow),
    typeGroup('Font', fontGrid),
    typeGroup('Text size', sizeRow),
    typeGroup('Line spacing', lineSeg),
    typeGroup('Margins', marginSeg),
    typeFoot,
  );
  typeSheet.append(typeHead, typeBody);

  readerView.append(
    progressTrack, readerTop, scrollEl, readerFoot, returnPill, scrim, tocSheet, typeSheet,
  );
  main.append(libraryView, readerView);
  panel.append(banner, main);
  root.append(panel);

  return {
    panelRoot: panel,
    banner,
    libraryView,
    importBtn,
    fileInput,
    booksEl,
    readerView,
    progressFill,
    backBtn,
    readerBookEl,
    readerChapterEl,
    contentsBtn,
    typeBtn,
    scrollEl,
    readerFoot,
    prevPageBtn,
    nextPageBtn,
    statusEl,
    returnPill,
    scrim,
    tocSheet,
    tocCloseBtn,
    tocSummary,
    tocList,
    typeSheet,
    typeCloseBtn,
    themeBtns,
    fontBtns,
    sizeSlider,
    fontDownBtn,
    fontUpBtn,
    lineBtns,
    marginBtns,
    resetBtn,
  };
};

// ---------------------------------------------------------------- render

function renderBanner(): void {
  ui.banner.hidden = !state.error;
  ui.banner.textContent = state.error ?? '';
}

const formatBookMeta = (progress: BookProgress | undefined, total: number): string => {
  if (!progress) return 'Not started';
  if (total > 0) {
    const percent = overallPercent(progress, total);
    return progress.chapterTitle
      ? `${percent}% · ${progress.chapterTitle}`
      : `Ch. ${Math.min(progress.chapterIndex + 1, total)} of ${total} · ${percent}%`;
  }
  return progress.chapterTitle || `Ch. ${progress.chapterIndex + 1}`;
};

function renderBooks(): void {
  if (!ui) return;
  const hasBooks = state.library.books.length > 0;
  ui.importBtn.textContent = state.importing ? 'Importing…' : 'Import';
  ui.importBtn.disabled = state.importing || state.loadingLibrary;
  ui.booksEl.replaceChildren();

  if (state.loadingLibrary && !hasBooks) {
    const loading = el('div', 'br-loading');
    const spinner = el('span', 'br-spinner');
    spinner.setAttribute('aria-hidden', 'true');
    loading.append(spinner, el('span', undefined, 'Loading your library…'));
    ui.booksEl.append(loading);
    return;
  }
  if (!hasBooks) {
    const empty = el('div', 'br-empty');
    const iconWrap = el('span', 'br-empty-icon');
    iconWrap.innerHTML = iconMarkup('book', 24);
    empty.append(
      iconWrap,
      el('div', 'br-empty-title', 'No books yet'),
      el('div', 'br-empty-copy', 'Import an .epub to read it here while the agent works. Books stay on this machine.'),
      el('div', 'br-empty-copy', 'Tip: drag an .epub anywhere in this panel.'),
    );
    ui.booksEl.append(empty);
    return;
  }

  const ordered = [...state.library.books].sort((a, b) => {
    if (a.id === state.library.lastBookId) return -1;
    if (b.id === state.library.lastBookId) return 1;
    return b.addedAt - a.addedAt;
  });

  for (const book of ordered) {
    const row = el('div', 'br-book-row');
    const open = el('button', 'br-book');
    open.type = 'button';
    open.setAttribute('aria-label', `Open ${book.title}${book.author ? ` by ${book.author}` : ''}`);

    const mainCol = el('span', 'br-book-main');
    mainCol.append(el('span', 'br-book-title', book.title || book.fileName));
    if (book.author) mainCol.append(el('span', 'br-book-author', book.author));

    const progress = state.library.progress[book.id];
    const total = progress?.totalChapters ?? 0;
    const progressWrap = el('span', 'br-book-progress');
    progressWrap.append(el('span', 'br-book-meta', formatBookMeta(progress, total)));
    if (progress && total > 0) {
      const bar = el('span', 'br-book-bar');
      const fill = el('i');
      fill.style.width = `${overallPercent(progress, total)}%`;
      bar.append(fill);
      progressWrap.append(bar);
    }
    mainCol.append(progressWrap);
    open.append(buildCover(book), mainCol);
    open.addEventListener('click', () => { void openBook(book); });

    const confirming = state.confirmingDeleteId === book.id;
    const remove = el(
      'button',
      confirming ? 'br-remove br-remove-confirm' : 'br-remove',
      confirming ? 'Remove?' : undefined,
    );
    remove.type = 'button';
    if (confirming) {
      remove.setAttribute('aria-label', `Confirm removing ${book.title}`);
    } else {
      remove.setAttribute('aria-label', `Remove ${book.title} from library`);
      remove.title = 'Remove from library';
      remove.innerHTML = iconMarkup('trash', 16);
    }
    remove.addEventListener('click', () => {
      if (state.confirmingDeleteId === book.id) {
        void deleteBookById(book.id);
        return;
      }
      if (deleteConfirmTimer) clearTimeout(deleteConfirmTimer);
      state.confirmingDeleteId = book.id;
      renderBooks();
      deleteConfirmTimer = setTimeout(() => {
        deleteConfirmTimer = null;
        if (state.confirmingDeleteId === book.id) {
          state.confirmingDeleteId = null;
          renderBooks();
        }
      }, 4000);
    });

    row.append(open, remove);
    ui.booksEl.append(row);
  }
}

function renderOpening(book: BookMeta): void {
  applyReaderVars();
  ui.readerBookEl.textContent = book.title || book.fileName;
  ui.readerChapterEl.textContent = 'Opening book…';
  ui.progressFill.style.width = '0%';
  ui.readerFoot.hidden = true;
  ui.returnPill.hidden = true;
  ui.prevPageBtn.disabled = true;
  ui.nextPageBtn.disabled = true;
  ui.scrollEl.replaceChildren();
  const wrap = el('div', 'br-opening');
  const spinner = el('span', 'br-spinner');
  spinner.setAttribute('aria-hidden', 'true');
  wrap.append(spinner, el('div', 'br-opening-title', book.title || book.fileName), el('div', undefined, 'Opening your book…'));
  ui.scrollEl.append(wrap);
}

function updateProgressUi(): void {
  if (!state.book || !state.parsed) return;
  const total = state.parsed.chapters.length;
  const index = state.chapterIndex;
  const chapter = state.parsed.chapters[index];
  if (!chapter) return;
  const fraction = currentFraction();
  const overall = Math.round(((index + fraction) / total) * 100);
  ui.progressFill.style.width = `${overall}%`;
  const scroller = ui.scrollEl;
  const fitsOneScreen = scroller.scrollHeight <= scroller.clientHeight + 4;
  const timeLabel = fitsOneScreen ? '' : readingTimeLabel(chapter.wordCount, fraction);
  const caption = timeLabel || `Chapter ${index + 1} of ${total}`;
  ui.statusEl.textContent = `${overall}% · ${caption}`;
  ui.statusEl.setAttribute('aria-label', `${overall} percent through the book. ${caption}.`);
  const max = scroller.scrollHeight - scroller.clientHeight;
  const atTop = index <= 0 && scroller.scrollTop <= 2;
  const atBottom = index >= total - 1 && scroller.scrollTop >= max - 2;
  ui.prevPageBtn.disabled = atTop;
  ui.nextPageBtn.disabled = atBottom;
}

function renderReader(): void {
  if (!state.book || !state.parsed) return;
  applyReaderVars();
  const chapter = state.parsed.chapters[state.chapterIndex];
  if (!chapter) return;
  ui.readerFoot.hidden = false;
  ui.readerBookEl.textContent = state.book.title;
  ui.readerChapterEl.textContent = chapter.title;
  ui.returnPill.hidden = state.backStack.length === 0;

  ui.scrollEl.replaceChildren();
  const article = el('article', 'br-chapter');
  const body = el('div', 'br-chapter-body');
  body.innerHTML = chapter.html;
  article.append(body);
  ui.scrollEl.append(article);

  restoreLocation();
  updateProgressUi();
}

function renderAll(): void {
  if (!ui) return;
  renderBanner();
  const reading = isReadingView();
  ui.libraryView.hidden = reading;
  ui.readerView.hidden = !reading;
  if (state.opening) {
    renderOpening(state.opening);
    return;
  }
  if (state.book && state.parsed) {
    renderReader();
    return;
  }
  renderBooks();
}

// ---------------------------------------------------------------- wire up

const onReaderClick = (event: MouseEvent): void => {
  const target = event.target as Element | null;
  const anchor = target?.closest('a[href]');
  if (!anchor || !ui.scrollEl.contains(anchor)) return;
  event.preventDefault();
  handleInBookLink(anchor.getAttribute('href') ?? '');
};

const onScroll = (): void => {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    if (!state.book || !state.parsed) return;
    updateProgressUi();
    recordProgress();
  });
};

const onKeydown = (event: KeyboardEvent): void => {
  if (state.sheet) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSheet();
      return;
    }
    if (event.key === 'Tab') trapSheetTab(event);
    return;
  }
  if (!state.book || !state.parsed) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ') {
    event.preventDefault();
    turnPage(1);
  } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
    event.preventDefault();
    turnPage(-1);
  } else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    ui.scrollEl.scrollTo({
      top: event.key === 'Home' ? 0 : ui.scrollEl.scrollHeight,
      behavior: scrollBehavior(),
    });
  }
};

const wireEvents = (): void => {
  ui.importBtn.addEventListener('click', () => ui.fileInput.click());
  ui.fileInput.addEventListener('change', () => {
    const files = ui.fileInput.files;
    if (files && files.length > 0) void importFiles(files);
    ui.fileInput.value = '';
  });

  const panel = ui.panelRoot;
  panel.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    if (!isReadingView()) panel.classList.add('br-drop');
  });
  panel.addEventListener('dragleave', () => panel.classList.remove('br-drop'));
  panel.addEventListener('drop', (event) => {
    event.preventDefault();
    panel.classList.remove('br-drop');
    if (isReadingView()) {
      state.error = 'Go back to your library to import books.';
      renderBanner();
      return;
    }
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      void importFiles(event.dataTransfer.files);
    }
  });

  ui.backBtn.addEventListener('click', () => closeBook());
  ui.prevPageBtn.addEventListener('click', () => turnPage(-1));
  ui.nextPageBtn.addEventListener('click', () => turnPage(1));
  ui.returnPill.addEventListener('click', () => returnToPrevious());
  ui.contentsBtn.addEventListener('click', () => {
    if (state.sheet === 'toc') closeSheet();
    else openSheet('toc');
  });
  ui.typeBtn.addEventListener('click', () => {
    if (state.sheet === 'type') closeSheet();
    else openSheet('type');
  });
  ui.scrim.addEventListener('click', () => closeSheet());
  ui.tocCloseBtn.addEventListener('click', () => closeSheet());
  ui.typeCloseBtn.addEventListener('click', () => closeSheet());
  ui.scrollEl.addEventListener('click', onReaderClick);
  ui.scrollEl.addEventListener('scroll', onScroll, { passive: true });

  for (const btn of ui.themeBtns) {
    btn.addEventListener('click', () => {
      const value = btn.dataset.value;
      if (!isReadingTheme(value)) return;
      updateSettings((current) => ({ ...current, theme: value }));
    });
  }
  for (const btn of ui.fontBtns) {
    btn.addEventListener('click', () => {
      const value = btn.dataset.value as FontChoice | undefined;
      if (!value || !FONT_OPTIONS.some((option) => option.value === value)) return;
      updateSettings((current) => ({ ...current, font: value }));
    });
  }
  for (const btn of ui.lineBtns) {
    btn.addEventListener('click', () => {
      const value = btn.dataset.value as LineSpacing | undefined;
      if (!value || !LINE_SPACING_OPTIONS.some((option) => option.value === value)) return;
      updateSettings((current) => ({ ...current, lineSpacing: value }));
    });
  }
  for (const btn of ui.marginBtns) {
    btn.addEventListener('click', () => {
      const value = btn.dataset.value as MarginChoice | undefined;
      if (!value || !MARGIN_OPTIONS.some((option) => option.value === value)) return;
      updateSettings((current) => ({ ...current, margin: value }));
    });
  }
  ui.sizeSlider.addEventListener('input', () => {
    const value = Number(ui.sizeSlider.value);
    if (!Number.isFinite(value)) return;
    updateSettings((current) => ({ ...current, fontSize: clampFontSize(value) }));
  });
  ui.fontDownBtn.addEventListener('click', () => {
    updateSettings((current) => ({ ...current, fontSize: clampFontSize(current.fontSize - 1) }));
  });
  ui.fontUpBtn.addEventListener('click', () => {
    updateSettings((current) => ({ ...current, fontSize: clampFontSize(current.fontSize + 1) }));
  });
  ui.resetBtn.addEventListener('click', () => {
    updateSettings((current) => ({ ...DEFAULT_SETTINGS, theme: current.theme }));
  });

  document.addEventListener('keydown', onKeydown);
};

host.onReady((ctx) => {
  applyHostReady(ctx, document.documentElement);
  if (mounted) return;
  mounted = true;
  ui = buildUi();
  wireEvents();
  renderAll();
  void (async () => {
    await loadStored();
    renderAll();
    await refreshLibrary();
  })();
});

window.addEventListener('pagehide', () => {
  if (state.book && state.parsed) recordProgress();
  saveLibraryNow();
  if (settingsSaveTimer) {
    clearTimeout(settingsSaveTimer);
    settingsSaveTimer = null;
    writeSettings();
  }
  host.dispose();
});
