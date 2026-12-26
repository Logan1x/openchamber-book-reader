import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookIdFor, hashBytes, overallPercent } from '../src/domain/library.ts';
import { resolvePath } from '../src/domain/epub.ts';

test('bookIdFor dedupes the same file', () => {
  const a = bookIdFor('My Book.epub', hashBytes(new Uint8Array([1, 2, 3])));
  const b = bookIdFor('my book.epub', hashBytes(new Uint8Array([1, 2, 3])));
  assert.equal(a, b);
  assert.match(a, /^my-book-[a-f0-9]+$/);
});

test('progress math', () => {
  assert.equal(overallPercent({ chapterIndex: 2, fraction: 0.5, updatedAt: 0 }, 10), 25);
  assert.equal(overallPercent(undefined, 10), 0);
  assert.equal(overallPercent({ chapterIndex: 0, fraction: 1, updatedAt: 0 }, 1), 100);
});

test('resolvePath joins and normalizes', () => {
  assert.equal(resolvePath('OEBPS/ch1.xhtml', '../Images/a.jpg'), 'Images/a.jpg');
  assert.equal(resolvePath('OEBPS/text/ch1.xhtml', 'img.png'), 'OEBPS/text/img.png');
  assert.equal(resolvePath('ch1.xhtml', 'a.jpg'), 'a.jpg');
});
