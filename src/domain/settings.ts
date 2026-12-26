export type ReadingTheme = 'paper' | 'sepia' | 'dark';
export type FontChoice = 'literary' | 'classic' | 'modern' | 'easy';
export type LineSpacing = 'compact' | 'standard' | 'relaxed';
export type MarginChoice = 'narrow' | 'medium' | 'wide';

export type ReadingSettings = {
  fontSize: number;
  theme: ReadingTheme;
  font: FontChoice;
  lineSpacing: LineSpacing;
  margin: MarginChoice;
};

export const FONT_SIZE_MIN = 13;
export const FONT_SIZE_MAX = 26;

export type FontOption = { value: FontChoice; label: string; stack: string };

export const FONT_OPTIONS: FontOption[] = [
  {
    value: 'literary',
    label: 'Literary',
    stack: '"Literata", Georgia, "Iowan Old Style", "Caladea", "Liberation Serif", serif',
  },
  {
    value: 'classic',
    label: 'Classic',
    stack: '"Linux Libertine O", "Palatino Linotype", "Book Antiqua", Palatino, "Gentium Book Basic", Georgia, serif',
  },
  {
    value: 'modern',
    label: 'Modern',
    stack: '"Avenir Next", "Segoe UI", Carlito, "Noto Sans", "Liberation Sans", system-ui, sans-serif',
  },
  {
    value: 'easy',
    label: 'Easy read',
    stack: '"Atkinson Hyperlegible", Verdana, "DejaVu Sans", "Noto Sans", sans-serif',
  },
];

export const LINE_SPACING_OPTIONS: Array<{ value: LineSpacing; label: string; height: number }> = [
  { value: 'compact', label: 'Compact', height: 1.4 },
  { value: 'standard', label: 'Standard', height: 1.68 },
  { value: 'relaxed', label: 'Relaxed', height: 1.95 },
];

export const MARGIN_OPTIONS: Array<{ value: MarginChoice; label: string; pad: number }> = [
  { value: 'narrow', label: 'Narrow', pad: 14 },
  { value: 'medium', label: 'Medium', pad: 22 },
  { value: 'wide', label: 'Wide', pad: 34 },
];

export const DEFAULT_SETTINGS: ReadingSettings = {
  fontSize: 17,
  theme: 'paper',
  font: 'literary',
  lineSpacing: 'standard',
  margin: 'medium',
};

export const clampFontSize = (value: number): number => (
  Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, Math.round(value)))
);

export const fontStack = (font: FontChoice): string => (
  FONT_OPTIONS.find((option) => option.value === font)?.stack ?? FONT_OPTIONS[0]!.stack
);

export const lineHeight = (spacing: LineSpacing): number => (
  LINE_SPACING_OPTIONS.find((option) => option.value === spacing)?.height ?? 1.68
);

export const marginPad = (margin: MarginChoice): number => (
  MARGIN_OPTIONS.find((option) => option.value === margin)?.pad ?? 22
);

const isOneOf = <T extends string>(value: unknown, options: readonly T[]): value is T => (
  typeof value === 'string' && (options as readonly string[]).includes(value)
);

export const isReadingTheme = (value: unknown): value is ReadingTheme => (
  isOneOf(value, ['paper', 'sepia', 'dark'] as const)
);

/** Validate settings read from storage (old hosts and hand-edited values fail soft). */
export const sanitizeSettings = (raw: unknown): ReadingSettings => {
  const value = raw && typeof raw === 'object' ? raw as Partial<ReadingSettings> : {};
  return {
    fontSize: typeof value.fontSize === 'number' && Number.isFinite(value.fontSize)
      ? clampFontSize(value.fontSize)
      : DEFAULT_SETTINGS.fontSize,
    theme: isReadingTheme(value.theme) ? value.theme : DEFAULT_SETTINGS.theme,
    font: isOneOf(value.font, ['literary', 'classic', 'modern', 'easy'] as const)
      ? value.font
      : DEFAULT_SETTINGS.font,
    lineSpacing: isOneOf(value.lineSpacing, ['compact', 'standard', 'relaxed'] as const)
      ? value.lineSpacing
      : DEFAULT_SETTINGS.lineSpacing,
    margin: isOneOf(value.margin, ['narrow', 'medium', 'wide'] as const)
      ? value.margin
      : DEFAULT_SETTINGS.margin,
  };
};

const READING_WPM = 230;

/** Approximate minutes left in the current chapter at an average reading pace. */
export const minutesLeft = (words: number, fraction: number, wpm = READING_WPM): number => {
  if (!Number.isFinite(words) || words <= 0) return 0;
  const remaining = words * (1 - Math.min(1, Math.max(0, fraction)));
  return Math.max(1, Math.round(remaining / wpm));
};

/** Kindle-style footer label for the current chapter. */
export const readingTimeLabel = (words: number, fraction: number): string => {
  if (!Number.isFinite(words) || words <= 0) return '';
  const remaining = words * (1 - Math.min(1, Math.max(0, fraction)));
  if (remaining <= 0) return 'End of chapter';
  const exact = remaining / READING_WPM;
  if (exact < 0.75) return '<1 min left in chapter';
  return `${Math.round(exact)} min left in chapter`;
};
