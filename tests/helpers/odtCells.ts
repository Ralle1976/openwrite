import JSZip from 'jszip';

const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/** An OpenDocument file whose one-row table has the cells the caller writes. */
export async function odtWithCells(...cells: string[]): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
  zip.file(
    'content.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.3">
<office:body><office:text><table:table table:name="Outer"><table:table-row>${cells
      .map((cell) => `<table:table-cell>${cell}</table:table-cell>`)
      .join('')}</table:table-row></table:table></office:text></office:body></office:document-content>`,
  );
  zip.file('Pictures/logo.png', PNG, { base64: true });
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** The picture of the file, in a frame anchored the way the caller states. */
export const picture = (anchor: string): string =>
  `<draw:frame draw:name="Logo" text:anchor-type="${anchor}" svg:width="2cm" svg:height="1cm" draw:z-index="0"><draw:image xlink:href="Pictures/logo.png" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`;

/** A table of one cell, as it stands inside a cell. */
export const innerTable =
  '<table:table table:name="Inner"><table:table-row><table:table-cell><text:p>Inner cell</text:p></table:table-cell></table:table-row></table:table>';
