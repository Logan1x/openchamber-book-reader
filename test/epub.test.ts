import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { parseEpub } from '../src/domain/epub.ts';

const makeEpub = async (): Promise<Uint8Array> => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`);
  zip.file('OEBPS/content.opf', `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Test &amp; Book</dc:title><dc:creator>Jane Writer</dc:creator>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ch1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/>
    <item id="pic" href="images/pic.jpg" media-type="image/jpeg"/>
    <item id="cover" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>
  </manifest>
  <spine><itemref idref="ch1"/><itemref idref="ch2"/></spine>
</package>`);
  zip.file('OEBPS/nav.xhtml', `<?xml version="1.0"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
  <body><nav epub:type="toc"><ol>
    <li><a href="text/ch1.xhtml">Part One</a></li>
    <li><a href="text/ch2.xhtml#opening">Part Two</a>
      <ol><li><a href="text/ch2.xhtml#later">Later</a></li></ol>
    </li>
  </ol></nav></body>
</html>`);
  zip.file('OEBPS/text/ch1.xhtml', `<?xml version="1.0"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>ignored</title><style>p{color:red}</style></head>
<body><h1>Part One</h1><p onclick="steal()">Hello <em>there</em>.</p><script>alert(1)</script>
<a href="ch2.xhtml#opening">Go</a></body></html>`);
  zip.file('OEBPS/text/ch2.xhtml', `<?xml version="1.0"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Fallback</title></head>
<body><h2 id="opening">Part Two</h2><p>Second chapter text here.</p>
<p id="later">More words.</p><img src="../images/pic.jpg" alt="pic"/></body></html>`);
  zip.file('OEBPS/images/pic.jpg', new Uint8Array([1, 2, 3, 4]));
  zip.file('OEBPS/images/cover.jpg', new Uint8Array([5, 6, 7, 8]));
  return zip.generateAsync({ type: 'uint8array' });
};

test('parseEpub extracts metadata, TOC, chapters, cover and inlines images', async () => {
  const book = await parseEpub(await makeEpub());
  assert.equal(book.title, 'Test & Book');
  assert.equal(book.author, 'Jane Writer');
  assert.equal(book.chapters.length, 2);

  const [first, second] = book.chapters;
  assert.equal(first?.title, 'Part One');
  assert.equal(first?.href, 'OEBPS/text/ch1.xhtml');
  assert.match(first?.html ?? '', /Hello <em>there<\/em>/);
  assert.doesNotMatch(first?.html ?? '', /<script/i);
  assert.doesNotMatch(first?.html ?? '', /onclick/i);
  assert.doesNotMatch(first?.html ?? '', /<style/i);
  assert.match(first?.html ?? '', /href="ch2\.xhtml#opening"/);
  assert.ok((first?.wordCount ?? 0) > 0);

  // Image path resolves from OEBPS/text back to OEBPS/images and inlines.
  assert.match(second?.html ?? '', /src="data:image\/jpeg;base64,/);
  assert.equal(book.cover, 'data:image/jpeg;base64,BQYHCA==');

  assert.deepEqual(book.toc, [
    { label: 'Part One', href: 'OEBPS/text/ch1.xhtml', anchor: '', depth: 0, chapterIndex: 0 },
    { label: 'Part Two', href: 'OEBPS/text/ch2.xhtml', anchor: 'opening', depth: 0, chapterIndex: 1 },
    { label: 'Later', href: 'OEBPS/text/ch2.xhtml', anchor: 'later', depth: 1, chapterIndex: 1 },
  ]);
});

test('parseEpub falls back to chapter titles when there is no TOC', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', `<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>`);
  zip.file('book.opf', `<package><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>No TOC</dc:title></metadata>
    <manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest>
    <spine><itemref idref="a"/></spine></package>`);
  zip.file('a.xhtml', `<html><head><title>Chapter Alpha</title></head><body><p>Text.</p></body></html>`);
  const book = await parseEpub(await zip.generateAsync({ type: 'uint8array' }));
  assert.equal(book.chapters[0]?.title, 'Chapter Alpha');
  assert.equal(book.toc.length, 1);
  assert.equal(book.toc[0]?.label, 'Chapter Alpha');
  assert.equal(book.toc[0]?.chapterIndex, 0);
  assert.equal(book.cover, null);
});
