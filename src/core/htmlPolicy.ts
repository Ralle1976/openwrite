/**
 * What imported document HTML may contain. Every element and attribute not
 * named here is written as the tokenizer read it, with only its quote escaped.
 */

/** Elements dropped while their content stays: the editor has no use for the element itself. */
export const UNWRAPPED_TAGS = new Set([
  'html',
  'head',
  'body',
  'form',
  'template',
  'frameset',
  // Plugins, frames and media the editor cannot show.
  'object',
  'applet',
  'embed',
  'frame',
  'fencedframe',
  'portal',
  'base',
  'link',
  'meta',
  'param',
  'video',
  'audio',
  'source',
  'track',
  // SMIL: an animation element writes an attribute onto its parent, whatever the attribute is.
  'animate',
  'animatemotion',
  'animatetransform',
  'set',
  'discard',
  'mpath',
  'foreignobject',
]);

/** Elements that have no end tag. */
export const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/** Raw-text elements whose body is text a document may carry; the others go with their body. */
export const TEXT_BODIES = new Set(['textarea', 'xmp', 'plaintext']);

/** Their subtree is dropped whole: no editor node needs SVG or MathML. */
export const FOREIGN_ROOTS = new Set(['svg', 'math']);

/** A name with anything else in it (`o:p`, `img=x`, `" onerror`) is not written. */
export const TAG_NAME_RE = /^[a-z][a-z0-9-]*$/;
export const ATTRIBUTE_NAME_RE = /^[a-z][a-z0-9_.:-]*$/;

/** Attributes the browser resolves as a URL. `src` and `srcset` are valid on an image only. */
export const URL_ATTRIBUTES = new Set(['cite', 'href', 'longdesc', 'src', 'srcset', 'usemap']);

/** Attributes that never have a legitimate use in imported document HTML. */
export const DROPPED_ATTRIBUTES = new Set([
  // Form submission and tracking.
  'action',
  'formaction',
  'ping',
  'background',
  // A document or image an element loads; the elements that have them are unwrapped.
  'poster',
  'data',
  'srcdoc',
  // Namespaced links, custom-element upgrades.
  'xlink:href',
  'is',
  'nonce',
  // SMIL: `<animate>` and `<set>` write these onto their parent.
  'attributename',
  'values',
  'from',
  'to',
  'by',
]);

/**
 * What turns a style attribute into a request or a script: a URL loader, a
 * reference to an attribute, an import, or a legacy binding.
 */
export const LOADING_CSS =
  /url\s*\(|src\s*\(|image-set\s*\(|image\(|cross-fade\(|attr\s*\(|@import|expression\s*\(|behavior\s*:|-moz-binding|javascript:|vbscript:/i;
