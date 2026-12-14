/**
 * The running header and the running footer of a Word file.
 *
 * A band lives in its own part of the archive; the section of the document
 * points at it and the relations of the document carry the way there.
 */
import JSZip from 'jszip';
import { readDocxBandText, type DocxBandText } from './docxBandText';
import { findChildren, parseXml, type XmlNode } from './odtXml';

/** The id of the relation a band reference points at. */
function relationId(node: XmlNode): string | undefined {
  const direct = node.attrs['r:id'];
  if (direct) return direct;

  for (const [name, value] of Object.entries(node.attrs)) {
    if (name.endsWith(':id') && !name.startsWith('w:')) return value;
  }
  return undefined;
}

/** The part of the archive a relation points at. */
function resolveTarget(base: string, target: string): string | null {
  if (!target || target.includes('://')) return null;
  if (target.startsWith('/')) return target.slice(1);

  const segments = base.split('/');
  for (const part of target.split('/')) {
    if (part === '..') segments.pop();
    else if (part !== '.' && part !== '') segments.push(part);
  }
  return segments.join('/');
}

/** The relations of the document, by their id. */
export async function readDocxRelations(zip: JSZip): Promise<Map<string, string>> {
  const relations = new Map<string, string>();
  const file = zip.file('word/_rels/document.xml.rels');
  if (!file) return relations;

  const root = parseXml(await file.async('string'));
  if (!root) return relations;

  for (const relation of findChildren(root, 'Relationship')) {
    const id = relation.attrs['Id'];
    const target = relation.attrs['Target'];
    if (!id || !target) continue;
    if (relation.attrs['TargetMode'] === 'External') continue;
    relations.set(id, target);
  }
  return relations;
}

/**
 * Read the band a reference points at.
 *
 * A reference to a part the file does not carry is no band: the import then
 * leaves the band of the editor as it is.
 */
export async function readDocxBand(
  zip: JSZip,
  relations: Map<string, string>,
  reference: XmlNode | undefined,
): Promise<DocxBandText | undefined> {
  if (!reference) return undefined;

  const id = relationId(reference);
  if (!id) return undefined;

  const target = relations.get(id);
  if (!target) return undefined;

  const path = resolveTarget('word', target);
  if (!path) return undefined;

  const file = zip.file(path);
  if (!file) return undefined;

  return readDocxBandText(await file.async('string'));
}
