/**
 * The text of a running header or a footer of a Word file.
 *
 * Word writes a band into its own part of the archive. Its text sits in the
 * runs of its paragraphs, and the page number is a field that comes in two
 * shapes: a field in one element and a field that spans several runs. A part
 * of the text can sit inside a tracked change of the file, so the reader also
 * says how each part of the text came into the band.
 */
import { bandTokenForField } from './headerFooterImport';
import { findChild, findChildren, parseXml, type XmlNode } from './odtXml';

/**
 * One part of a band's text, by how it came into the band: plain text, text a
 * tracked insertion put in, or text a tracked deletion keeps marked.
 */
export interface DocxBandPart {
  kind: 'text' | 'insertion' | 'deletion';
  text: string;
  /** The id the Word file gave the change, for the id mapping on import. */
  wordId?: string;
  author?: string;
  date?: string;
}

/** The text of a band and what could not be read from it. */
export interface DocxBandText {
  /** The text of the band, with the fields that OpenWrite knows as tokens. */
  text: string;
  /** The text again, split by how each part came into the band. */
  parts: DocxBandPart[];
  /** A field of the band means something OpenWrite cannot show. */
  unknownField: boolean;
  /** The band carries a table or an image. */
  richLayout: boolean;
  /** The band has more than two parts; only the first two are taken over. */
  extraParts: boolean;
  /** The band carries tracked changes; the text is the one with them accepted. */
  revisions: boolean;
}

/** The state of a Word field while the runs of a band are read. */
type FieldState = 'text' | 'instruction' | 'result';

/** The change the runs below sit in, while a w:ins or w:del is open. */
interface BandChangeState {
  kind: 'insertion' | 'deletion';
  wordId: string;
  author: string;
  date: string;
}

interface BandReader {
  text: string;
  unknownField: boolean;
  richLayout: boolean;
  revisions: boolean;
  parts: DocxBandPart[];
  stack: BandChangeState[];
  field: FieldState;
  instruction: string;
  result: string;
}

function createReader(): BandReader {
  return {
    text: '',
    unknownField: false,
    richLayout: false,
    revisions: false,
    parts: [],
    stack: [],
    field: 'text',
    instruction: '',
    result: '',
  };
}

/** The text of an element that carries only text. */
function textOf(node: XmlNode): string {
  return node.children.filter((child): child is string => typeof child === 'string').join('');
}

/** The change the reader sits in, or none when the runs are plain. */
function currentChange(reader: BandReader): BandChangeState | null {
  return reader.stack.length > 0 ? reader.stack[reader.stack.length - 1] : null;
}

/** Put a piece of text into the parts of the band, joined with the part before. */
function appendPart(reader: BandReader, value: string): void {
  if (!value) return;
  const change = currentChange(reader);
  const kind = change ? change.kind : 'text';
  const last = reader.parts[reader.parts.length - 1];
  const sameChange =
    last &&
    last.kind === kind &&
    (kind === 'text' ||
      (last.wordId === change!.wordId && last.author === change!.author && last.date === change!.date));
  if (sameChange) {
    last.text += value;
    return;
  }
  reader.parts.push(
    change
      ? { kind, text: value, wordId: change.wordId, author: change.author, date: change.date }
      : { kind: 'text', text: value },
  );
}

/** Close a field: its instruction decides whether it becomes a token. */
function closeField(reader: BandReader): void {
  if (reader.field === 'text') return;

  const name = reader.instruction.trim().split(/\s+/)[0] ?? '';
  const token = bandTokenForField(name);
  if (token) {
    reader.text += token;
    appendPart(reader, token);
  } else {
    // An unknown field keeps the text it last showed, so nothing is lost.
    if (name) reader.unknownField = true;
    reader.text += reader.result;
    appendPart(reader, reader.result);
  }

  reader.field = 'text';
  reader.instruction = '';
  reader.result = '';
}

function emitText(reader: BandReader, value: string): void {
  if (reader.field === 'result') reader.result += value;
  else if (reader.field === 'text') {
    reader.text += value;
    appendPart(reader, value);
  }
}

function readFieldChar(reader: BandReader, type: string): void {
  if (type === 'begin') {
    reader.field = 'instruction';
    reader.instruction = '';
    reader.result = '';
    return;
  }
  if (type === 'separate') {
    if (reader.field === 'instruction') reader.field = 'result';
    return;
  }
  if (type === 'end') closeField(reader);
}

function readRun(reader: BandReader, run: XmlNode): void {
  for (const child of run.children) {
    if (typeof child === 'string') continue;
    switch (child.tag) {
      case 'w:t':
      case 'w:delText':
        emitText(reader, textOf(child));
        break;
      case 'w:instrText':
      case 'w:delInstrText':
        if (reader.field === 'instruction') reader.instruction += textOf(child);
        break;
      case 'w:fldChar':
        readFieldChar(reader, child.attrs['w:fldCharType'] ?? '');
        break;
      case 'w:tab':
        if (reader.field === 'text') {
          reader.text += '\t';
          appendPart(reader, '\t');
        }
        break;
      case 'w:br':
      case 'w:cr':
        // A band is one line, so a line break becomes a space.
        if (reader.field === 'text') {
          reader.text += ' ';
          appendPart(reader, ' ');
        }
        break;
      case 'w:noBreakHyphen':
        emitText(reader, '-');
        break;
      case 'w:drawing':
      case 'w:pict':
      case 'w:object':
        reader.richLayout = true;
        break;
      default:
        break;
    }
  }
}

/** A field that stands in one element: its instruction and its cached result. */
function readSimpleField(reader: BandReader, field: XmlNode): void {
  const instruction = field.attrs['w:instr'] ?? '';
  const name = instruction.trim().split(/\s+/)[0] ?? '';
  const token = bandTokenForField(name);

  if (token) {
    reader.text += token;
    appendPart(reader, token);
    return;
  }
  if (name) reader.unknownField = true;

  for (const child of field.children) {
    if (typeof child === 'string') continue;
    if (child.tag === 'w:r') readRun(reader, child);
  }
}

/** Walk the children of a node in the order they are written. */
function walkChildren(reader: BandReader, node: XmlNode): void {
  for (const child of node.children) {
    if (typeof child === 'string') continue;
    switch (child.tag) {
      case 'w:r':
        readRun(reader, child);
        break;
      case 'w:fldSimple':
        readSimpleField(reader, child);
        break;
      case 'w:hyperlink':
      case 'w:smartTag':
      case 'w:sdtContent':
        walkChildren(reader, child);
        break;
      case 'w:ins':
      case 'w:del': {
        // The runs of a tracked change keep their change: what the band shows
        // as accepted text is marked again on import.
        reader.revisions = true;
        reader.stack.push({
          kind: child.tag === 'w:ins' ? 'insertion' : 'deletion',
          wordId: child.attrs['w:id'] ?? '',
          author: child.attrs['w:author'] ?? '',
          date: child.attrs['w:date'] ?? '',
        });
        walkChildren(reader, child);
        reader.stack.pop();
        break;
      }
      case 'w:sdt': {
        const content = findChild(child, 'w:sdtContent');
        if (content) walkChildren(reader, content);
        break;
      }
      default:
        break;
    }
  }
}

/** Read the text of one paragraph of a band. */
function readParagraph(reader: BandReader, paragraph: XmlNode): void {
  walkChildren(reader, paragraph);
  closeField(reader);
}

/**
 * Read the text of a band out of a header or footer part of a Word file.
 *
 * The paragraphs of the band become one line: a band holds one line, and the
 * paragraphs are joined by a space. The parts keep the change each piece of
 * text came in under, so the import can rebuild the tracked changes.
 */
export function readDocxBandText(xml: string): DocxBandText {
  const root = parseXml(xml);
  const reader = createReader();
  if (!root) {
    return {
      text: '',
      parts: [],
      unknownField: false,
      richLayout: false,
      extraParts: false,
      revisions: false,
    };
  }

  if (findChildren(root, 'w:tbl').length > 0) reader.richLayout = true;

  const paragraphs = findChildren(root, 'w:p');
  paragraphs.forEach((paragraph, index) => {
    readParagraph(reader, paragraph);
    if (index < paragraphs.length - 1) appendPart(reader, ' ');
  });

  const text = reader.parts.map((part) => part.text).join('');
  return {
    text,
    parts: reader.parts,
    unknownField: reader.unknownField,
    richLayout: reader.richLayout,
    extraParts: (text.match(/\t/g)?.length ?? 0) > 1,
    revisions: reader.revisions,
  };
}
