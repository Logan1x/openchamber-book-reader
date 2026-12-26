import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFontSize,
  DEFAULT_SETTINGS,
  fontStack,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  lineHeight,
  marginPad,
  readingTimeLabel,
  sanitizeSettings,
} from '../src/domain/settings.ts';

test('clampFontSize stays in range', () => {
  assert.equal(clampFontSize(2), FONT_SIZE_MIN);
  assert.equal(clampFontSize(99), FONT_SIZE_MAX);
  assert.equal(clampFontSize(17.4), 17);
});

test('sanitizeSettings falls back for bad values and preserves good ones', () => {
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings({ fontSize: 'huge', theme: 'neon', font: 'comic', lineSpacing: 3, margin: 9 }), DEFAULT_SETTINGS);
  const custom = sanitizeSettings({
    fontSize: 21,
    theme: 'sepia',
    font: 'modern',
    lineSpacing: 'relaxed',
    margin: 'wide',
  });
  assert.deepEqual(custom, {
    fontSize: 21,
    theme: 'sepia',
    font: 'modern',
    lineSpacing: 'relaxed',
    margin: 'wide',
  });
});

test('typography lookups resolve', () => {
  assert.match(fontStack('literary'), /Literata/);
  assert.match(fontStack('modern'), /sans-serif/);
  assert.ok(lineHeight('relaxed') > lineHeight('standard'));
  assert.ok(marginPad('wide') > marginPad('narrow'));
});

test('reading time label describes the chapter position', () => {
  assert.equal(readingTimeLabel(0, 0), '');
  assert.equal(readingTimeLabel(2300, 1), 'End of chapter');
  assert.equal(readingTimeLabel(2300, 0), '10 min left in chapter');
  assert.equal(readingTimeLabel(230, 0.5), '<1 min left in chapter');
});
