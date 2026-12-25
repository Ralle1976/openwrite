/**
 * The limits of an imported archive (#6). A Word or an OpenDocument file is a
 * ZIP, and its directory may claim anything about the parts: the tests hand
 * the guard archives written byte by byte, with honest claims, with lies, and
 * with a part that never ends.
 */
import { describe, expect, it } from 'vitest';
import { importDocxBuffer } from '../src/core/docxCodec';
import { parseDocToParagraphs } from '../src/core/docCompare';
import { readImportedFile, MAX_IMPORT_BYTES } from '../src/core/documentImport';
import { importOdtBuffer } from '../src/core/odtCodec';
import {
  loadDocumentArchive,
  MAX_ARCHIVE_ENTRIES,
  MAX_ARCHIVE_PART_BYTES,
} from '../src/core/zipGuards';
import { craftArchive, deflatedBytes, type ArchivePart } from './helpers/craftedArchive';

const MiB = 1024 * 1024;
const TOO_LARGE = 'A part of the file is too large';
const TOO_MUCH = 'The file unpacks to too much';

const stored = (name: string, content: string, claimedSize?: number): ArchivePart => ({
  name,
  data: new TextEncoder().encode(content),
  claimedSize,
});

/** A part that unpacks to `size` bytes; the directory states `claimedSize`. */
const inflated = (name: string, size: number, claimedSize: number): ArchivePart => ({
  name,
  method: 'deflate',
  data: deflatedBytes(size),
  claimedSize,
});

/** The parts mammoth needs for a document of one paragraph. */
const DOCX_TEXT_PARTS: ArchivePart[] = [
  stored(
    '[Content_Types].xml',
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  ),
  stored(
    '_rels/.rels',
    '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  ),
  stored(
    'word/document.xml',
    '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:body><w:p><w:r><w:t>Legit paragraph</w:t></w:r></w:p></w:body></w:document>',
  ),
];

describe('Archive limits of an import', () => {
  it('rejects what the directory claims: too many parts, a part too large, too much altogether', async () => {
    const crowd = Array.from({ length: MAX_ARCHIVE_ENTRIES + 1 }, (_, index) => stored(`${index}.xml`, ''));
    await expect(loadDocumentArchive(craftArchive(crowd))).rejects.toThrow('The file carries too many parts');

    const part = stored('a', 'x', MAX_ARCHIVE_PART_BYTES + 1);
    await expect(loadDocumentArchive(craftArchive([part]))).rejects.toThrow(TOO_LARGE);

    // Each part stays under the limit of a part; together they pass the total.
    const sum = Array.from({ length: 5 }, (_, index) => stored(`${index}`, 'x', 60 * MiB));
    await expect(loadDocumentArchive(craftArchive(sum))).rejects.toThrow(TOO_MUCH);
  });

  it('accepts an archive inside the limits and hands back the loaded zip', async () => {
    const zip = await loadDocumentArchive(craftArchive([...DOCX_TEXT_PARTS]));
    expect(await zip.file('word/document.xml')?.async('string')).toContain('Legit paragraph');
  });

  it('rejects a part that unpacks past the limit although the directory claims less', async () => {
    const bomb = inflated('word/document.xml', MAX_ARCHIVE_PART_BYTES + 16 * MiB, 100);
    await expect(loadDocumentArchive(craftArchive([bomb]))).rejects.toThrow(TOO_LARGE);
  });

  it('stops a part that never ends at the limit instead of unpacking it whole', async () => {
    // 400 pieces of 64 MiB: 25 GiB of output from 26 MB of input. A reader
    // that unpacked the part before measuring it would run out of memory
    // here; the guard stops within the second piece.
    const piece = deflatedBytes(64 * MiB, { level: 9, finished: false });
    const stream = new Uint8Array(piece.length * 400);
    for (let index = 0; index < 400; index += 1) stream.set(piece, index * piece.length);
    await expect(
      loadDocumentArchive(craftArchive([{ name: 'word/document.xml', method: 'deflate', data: stream, claimedSize: 100 }])),
    ).rejects.toThrow(TOO_LARGE);
  }, 30_000);

  it('does not read a part past the limit', async () => {
    // Sound up to the limit, corrupt behind it: the corruption is what a
    // reader meets that unpacks the part whole; the guard turns before it.
    const stream = deflatedBytes(MAX_ARCHIVE_PART_BYTES + MiB);
    stream[stream.length - 1] = 0x07;
    await expect(
      loadDocumentArchive(craftArchive([{ name: 'word/document.xml', method: 'deflate', data: stream, claimedSize: 100 }])),
    ).rejects.toThrow(TOO_LARGE);
  });

  it('adds up what the parts really unpack to', async () => {
    const parts = Array.from({ length: 5 }, (_, index) => inflated(`p${index}`, 52 * MiB, 100));
    await expect(loadDocumentArchive(craftArchive(parts))).rejects.toThrow(TOO_MUCH);
  });
});

describe('The Word and OpenDocument paths run through the limits', () => {
  it('fails the import of a Word part above the limit, with an honest and with a lying directory', async () => {
    for (const claimedSize of [MAX_ARCHIVE_PART_BYTES + MiB, 100]) {
      // The package parts stay; the document part itself is the bomb.
      const archive = craftArchive([
        ...DOCX_TEXT_PARTS.slice(0, 2),
        inflated('word/document.xml', MAX_ARCHIVE_PART_BYTES + MiB, claimedSize),
      ]);
      await expect(importDocxBuffer(archive)).rejects.toThrow();
      const file = new File([archive], 'bomb.docx');
      expect(await readImportedFile(file, () => true)).toEqual({ ok: false, error: 'Import failed' });
    }
  });

  it('fails the import of an OpenDocument part above the limit', async () => {
    const archive = craftArchive([inflated('content.xml', MAX_ARCHIVE_PART_BYTES + MiB, 100)]);
    await expect(importOdtBuffer(archive, 'bomb.odt')).rejects.toThrow(TOO_LARGE);
  });

  it('keeps reading a document whose broken part nothing reads', async () => {
    const broken = deflatedBytes(64 * 1024);
    broken.fill(0xff, broken.length - 200);
    const html = await importDocxBuffer(
      craftArchive([...DOCX_TEXT_PARTS, { name: 'docProps/thumbnail.jpeg', method: 'deflate', data: broken, claimedSize: 64 * 1024 }]),
    );
    expect(html.html).toContain('Legit paragraph');
  });

  it('lends the limits to the document comparison, which reads a file of its own', async () => {
    const file = new File(['x'], 'big.docx');
    Object.defineProperty(file, 'size', { value: MAX_IMPORT_BYTES + 1 });
    await expect(parseDocToParagraphs(file)).rejects.toThrow('File too large');
  });
});
