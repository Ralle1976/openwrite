import { describe, expect, it } from 'vitest';
import { HOSTILE, LEGIT } from '../../scripts/sanitizer-corpus.mjs';
import { sanitizeImportedHtml } from './htmlSanitizer';

const HOST = 'https://attacker.invalid';
/** Passes the image whitelist, so a surviving `onerror` is the only signal a payload can give. */
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/** A tag as the sanitizer is allowed to write it: a plain name, plain attribute names, values in double quotes. */
const TAG_SOURCE = '<(?<tag>[a-z][a-z0-9-]*)(?<attrs>(?:\\s+[a-z][a-z0-9_.:-]*(?:="[^"<>]*")?)*\\s*)\\/?>';
const CANONICAL_TAG = new RegExp(TAG_SOURCE, 'g');
const CANONICAL_MARKUP = new RegExp(`^(?:[^<]|<\\/[a-z][a-z0-9-]*>|${TAG_SOURCE})+$`);

const SCRIPT_SCHEME = /^[\u0000-\u0020]*(?:javascript|vbscript):/i;
const DATA_SCHEME = /^[\u0000-\u0020]*data:/i;
const DATA_IMAGE = /^data:image\/(?:png|jpeg|jpg|gif|webp|bmp);base64,[a-z0-9+/=]+$/i;
const LOADING_CSS = /url\s*\(|image-set\s*\(|image\(|cross-fade\(|attr\s*\(|@import|expression\s*\(|behavior\s*:|-moz-binding/i;
/** Attributes that only ever ask the browser to load or submit something. */
const REQUEST_ATTRIBUTES = ['action', 'formaction', 'ping', 'background', 'poster', 'data', 'srcdoc', 'xlink:href'];
/** Elements that can run code, load a document, or hold text the tokenizer reads by other rules. */
const FORBIDDEN_ELEMENTS = [
  'script', 'style', 'iframe', 'object', 'embed', 'applet', 'svg', 'math', 'animate', 'animatemotion',
  'animatetransform', 'set', 'foreignobject', 'form', 'video', 'audio', 'base', 'link', 'meta', 'template',
  'textarea', 'title', 'xmp', 'plaintext', 'noscript',
];

const ESCAPES: Record<string, string> = { amp: '&', quot: '"', lt: '<', gt: '>' };
const unescape = (value: string) => value.replace(/&(amp|quot|lt|gt);/g, (_match, name: string) => ESCAPES[name]);

/** Reads the start tags of a sanitized string. Exact once `CANONICAL_MARKUP` held: no value holds a quote or an angle bracket. */
function writtenElements(html: string) {
  return [...html.matchAll(CANONICAL_TAG)].map((match) => ({
    tag: match.groups!.tag,
    attrs: Object.fromEntries(
      [...match.groups!.attrs.matchAll(/([a-z][a-z0-9_.:-]*)(?:="([^"]*)")?/g)].map(([, name, value]) => [name, unescape(value ?? '')]),
    ),
  }));
}

/**
 * The contract for one payload: the markup after it survives, every tag in the
 * result was written by the sanitizer, nothing in the result can run or load,
 * and a second pass changes nothing.
 */
function expectInert(payload: string): string {
  const clean = sanitizeImportedHtml(`${payload}<p>KEPT</p>`);
  expect(clean, 'the paragraph after the payload').toContain('<p>KEPT</p>');
  expect(clean, 'every tag is written by the sanitizer').toMatch(CANONICAL_MARKUP);
  for (const { tag, attrs } of writtenElements(clean)) {
    expect(FORBIDDEN_ELEMENTS, tag).not.toContain(tag);
    expect(Object.keys(attrs).filter((name) => name.startsWith('on')), `${tag} handlers`).toEqual([]);
    for (const name of ['href', 'src', 'srcset', 'cite']) {
      const value = attrs[name] ?? '';
      expect(value, `${tag} ${name}`).not.toMatch(SCRIPT_SCHEME);
      // An image may carry a data image; nothing else may carry `data:` at all.
      if (DATA_SCHEME.test(value)) {
        expect(tag === 'img' && (name === 'src' || name === 'srcset'), `${tag} ${name} carries data`).toBe(true);
        for (const candidate of name === 'srcset' ? value.split(',') : [value]) {
          expect(DATA_IMAGE.test(candidate.trim().split(/\s+/)[0]), `${tag} ${name}`).toBe(true);
        }
      }
    }
    for (const name of REQUEST_ATTRIBUTES) expect(attrs, `${tag} ${name}`).not.toHaveProperty(name);
    expect(attrs.style ?? '', `${tag} style`).not.toMatch(LOADING_CSS);
    if (tag === 'input') expect(attrs.type).toBe('checkbox');
  }
  expect(sanitizeImportedHtml(clean), 'a second pass').toBe(clean);
  return clean;
}

describe('hostile corpus', () => {
  it.each(HOSTILE)('$id is inert', ({ html }) => {
    expect(expectInert(html)).not.toContain('attacker.invalid');
  });
});

describe('SMIL and SVG', () => {
  it('drops an <animate> that writes a script URL into its link', () => {
    const payload = '<svg><a><animate attributeName="href" values="javascript:alert(1)" /><text>Click</text></a></svg>';
    expect(sanitizeImportedHtml(payload)).toBe('<p></p>');
  });

  it('drops a <set> that writes a script URL into its link', () => {
    const payload = '<svg><a><set attributeName="href" to="javascript:alert(1)" /><text>Click</text></a></svg>';
    expect(sanitizeImportedHtml(payload)).toBe('<p></p>');
  });

  it('drops a <set> that writes an event handler onto its parent', () => {
    const payload = '<svg><set attributeName="onclick" to="alert(1)" /><rect width="9" height="9" /></svg>';
    expect(sanitizeImportedHtml(payload)).toBe('<p></p>');
  });

  it('keeps no element from inside an SVG', () => {
    const payload = '<svg><use href="/a.svg#b" /><image href="javascript:alert(1)" /><a xlink:href="https://evil.example/">x</a></svg>';
    expect(sanitizeImportedHtml(payload)).toBe('<p></p>');
  });

  it('keeps the HTML that follows an SVG', () => {
    expect(sanitizeImportedHtml('<svg onload="alert(1)"><desc>Title</desc></svg><p>Kept</p>')).toBe('<p>Kept</p>');
  });

  it('keeps an HTML element that closes the SVG early, without its handler', () => {
    expect(sanitizeImportedHtml('<svg><p title=x" onclick="alert(1)">Kept</p></svg>')).toBe('<p title="x&quot;">Kept</p>');
  });

  it('treats a self-closing HTML element inside the SVG as the HTML the browser reads', () => {
    const payload = `<svg><p/><img src="${PNG}" onerror="alert(1)" alt="Pic"></svg>`;
    expect(sanitizeImportedHtml(payload)).toBe(`<p><img src="${PNG}" alt="Pic">`);
  });

  it('drops <foreignObject> and keeps what is HTML inside it', () => {
    expect(sanitizeImportedHtml(`<foreignObject><img src="${PNG}" onerror="alert(1)" alt="Pic"></foreignObject>`)).toBe(
      `<img src="${PNG}" alt="Pic">`,
    );
  });

  it('drops the SMIL attributes wherever they appear', () => {
    const payload = '<a href="/docs" attributeName="href" values="javascript:alert(1)" from="javascript:a" to="javascript:b" by="c">Docs</a>';
    expect(sanitizeImportedHtml(payload)).toBe('<a href="/docs">Docs</a>');
  });
});

describe('style attributes', () => {
  it.each([
    ['a quoted external url()', `background-image:url('${HOST}/a.png')`],
    ['an unquoted external url()', `background-image:url(${HOST}/a.png)`],
    ['a protocol-relative url()', 'background-image:url(//attacker.invalid/a.png)'],
    ['an entity-encoded url()', `background-image:&#x75;rl(${HOST}/a.png)`],
    ['a CSS-escaped url()', `background-image:\\75\\72\\6c(${HOST}/a.png)`],
    ['a CSS-escaped parenthesis', `background-image:\\75\\72\\6C\\28'${HOST}/a.png'\\29`],
    ['an entity-encoded parenthesis', `background-image:url&lpar;${HOST}/a.png&rpar;`],
    ['an entity-encoded quote', `background-image:url(&quot;${HOST}/a.png&quot;)`],
    ['a comment inside url()', `background-image:url(/**/${HOST}/a.png)`],
    ['image-set() with a string', `background-image:image-set('${HOST}/a.png' 1x)`],
    ['image-set() with a url()', `background-image:image-set(url(${HOST}/a.png) 1x)`],
    ['a cursor', `cursor:url(${HOST}/a.cur),auto`],
    ['a list marker', `list-style-image:url(${HOST}/a.png)`],
    ['a custom property holding the URL', `--bg:url(${HOST}/a.png);background-image:var(--bg)`],
    ['a reference to an attribute', 'background-image:attr(x url)'],
    ['an import', `@import '${HOST}/a.css'`],
    ['a legacy binding', `behavior:url(${HOST}/a.htc);-moz-binding:url(${HOST}/b.xml#x`],
    ['an expression', 'width:expression(alert(1))'],
    ['a loader behind real formatting', `color:#ff0000;font-size:12pt;text-align:center;background-image:url('${HOST}/a.png')`],
  ])('drops the whole attribute for %s', (_case, declarations) => {
    expect(sanitizeImportedHtml(`<p style="${declarations}">Text</p>`)).toBe('<p>Text</p>');
  });

  it('keeps inline formatting as it was written', () => {
    const formatted =
      '<p style="margin: 0; text-align: center; line-height: 1.5"><span style="color: #ff0000; background-color: #ffff00; ' +
      'font-family: Georgia, &quot;Times New Roman&quot;, serif; font-size: 12pt">Text</span></p>';
    expect(sanitizeImportedHtml(formatted)).toBe(formatted);
  });

  it('keeps a style that only names a font with an ampersand', () => {
    expect(sanitizeImportedHtml('<span style="font-family: Tom &amp; Jerry">Text</span>')).toBe(
      '<span style="font-family: Tom &amp; Jerry">Text</span>',
    );
  });
});

describe('URLs and the paths around them', () => {
  it.each([
    ['a tracking ping', `<a href="/target" ping="${HOST}/ping">Link</a>`, '<a href="/target">Link</a>'],
    ['a form action', `<form action="${HOST}/form"><button>Go</button></form>`, '<button>Go</button>'],
    ['a button formaction', '<form><button formaction="javascript:alert(1)">Go</button></form>', '<button>Go</button>'],
    ['a table background', `<table background="${HOST}/a.png"><tr><td>Cell</td></tr></table>`, '<table><tr><td>Cell</td></tr></table>'],
    ['a video poster', `<video poster="${HOST}/a.png" src="${HOST}/v.mp4"></video>`, '<p></p>'],
    ['an image input', `<input type="image" src="${HOST}/a.png">`, '<p></p>'],
    ['a namespaced link', '<math xlink:href="javascript:alert(1)"><mtext>x</mtext></math>', '<p></p>'],
    ['an iframe with a srcdoc', '<iframe srcdoc="<script>alert(1)</script>"></iframe>', '<p></p>'],
    ['a meta refresh', `<meta http-equiv="refresh" content="0;url=${HOST}/">`, '<p></p>'],
    ['a base href', `<base href="${HOST}/">`, '<p></p>'],
    ['an object', `<object data="${HOST}/a.html"></object>`, '<p></p>'],
    ['a poster and a data URL on an element that has no use for them', `<span poster="${HOST}/a.png" data="${HOST}/a.html">x</span>`, '<span>x</span>'],
    ['an image srcset', `<img src="${PNG}" srcset="javascript:alert(1) 1x">`, `<img src="${PNG}">`],
  ])('drops %s', (_case, payload, expected) => {
    expect(sanitizeImportedHtml(payload)).toBe(expected);
  });

  it.each([
    'https://example.com/spec',
    'http://example.com',
    'mailto:hi@example.com',
    'tel:+49-170',
    '/docs/guide.html',
    '../guide.html',
    '//example.com/guide.html',
    '#section',
    '?q=1',
  ])('keeps the link %s', (url) => {
    expect(sanitizeImportedHtml(`<a href="${url}">Link</a>`)).toBe(`<a href="${url}">Link</a>`);
  });

  it('keeps a query string as it was encoded', () => {
    expect(sanitizeImportedHtml('<a href="https://example.com/?a=1&amp;b=2">Link</a>')).toBe(
      '<a href="https://example.com/?a=1&amp;b=2">Link</a>',
    );
  });

  it('keeps a remote image source', () => {
    expect(sanitizeImportedHtml('<img src="https://example.com/pic.png" alt="Pic">')).toBe(
      '<img src="https://example.com/pic.png" alt="Pic">',
    );
  });

  it('loads a source from an image only', () => {
    const payload = `<video src="a.mp4"></video><embed src="a.swf"><script src="a.js"></script><img src="${PNG}">`;
    expect(sanitizeImportedHtml(payload)).toBe(`<img src="${PNG}">`);
  });
});

describe('where a tag-shaped regex disagrees with the tokenizer', () => {
  it.each([
    ['a quote inside an unquoted value', `<img src="${PNG}" title=x" onerror="alert(1)">`, `<img src="${PNG}" title="x&quot;">`],
    ['a slash between attributes', `<img/src="${PNG}"/onerror=alert(1)>`, `<img src="${PNG}">`],
    ['a raw-text element', `<xmp><a title="</xmp><img src="${PNG}" onerror=alert(1)>">`, `&lt;a title="<img src="${PNG}">">`],
    ['a comment that closes at its own dashes', `<!--><img src="${PNG}" onerror=alert(1)-->`, `<img src="${PNG}">`],
    ['a bogus comment', `<!foo <p title="x> <img src="${PNG}" onerror=alert(1)> <b>bold</b>`, `<img src="${PNG}"> <b>bold</b>`],
    ['a tag name with noise in it', '<img=x onerror=alert(1)><img" onerror=alert(1)>', '<p></p>'],
    ['a tag that never closes', '<p>Kept</p><img src=x onerror=', '<p>Kept</p>'],
    ['a NUL inside a tag name', '<scr\0ipt>alert(1)</scr\0ipt>', 'alert(1)'],
    ['a vertical tab inside a value', `<img src=x\vonerror=alert(1)>`, `<img src="x\vonerror=alert(1)">`],
  ])('reads %s like the browser does', (_case, payload, expected) => {
    expect(sanitizeImportedHtml(payload)).toBe(expected);
  });

  it.each([
    ['a numeric reference', '&#106;avascript:alert(1)'],
    ['a numeric reference without a semicolon', '&#106avascript:alert(1)'],
    ['a tab inside the scheme', 'java&Tab;script:alert(1)'],
    ['a newline inside the scheme', 'java&NewLine;script:alert(1)'],
    ['an encoded colon', 'javascript&colon;alert(1)'],
    ['a raw tab inside the scheme', 'java\tscript:alert(1)'],
  ])('keeps no link with %s', (_case, url) => {
    const [{ attrs }] = writtenElements(expectInert(`<a href="${url}">Link</a>`));
    expect(attrs.href ?? '').not.toMatch(SCRIPT_SCHEME);
  });
});

describe('legitimate markup', () => {
  it('arrives unchanged', () => {
    expect(sanitizeImportedHtml(LEGIT.html)).toBe(LEGIT.html);
  });

  it('keeps what a document carries besides formatting', () => {
    const document =
      '<h2 id="s1">Heading</h2><p>Text <strong>bold</strong> <em>italic</em> <code>a &lt; b</code> &amp; more</p>' +
      '<blockquote cite="https://example.com/source">Quote</blockquote><ol start="3" type="a"><li>Item</li></ol>' +
      '<table><tbody><tr><td colspan="2" style="border: 1px solid #000000">Cell</td></tr></tbody></table><hr>' +
      `<img src="${PNG}" alt="Pic" width="120" height="80">`;
    expect(sanitizeImportedHtml(document)).toBe(document);
  });

  it('turns a plain task list into the editor task list', () => {
    const payload = '<ul><li><input type="checkbox" checked> Done</li><li><input type="checkbox"> Open</li></ul>';
    expect(sanitizeImportedHtml(payload)).toBe(
      '<ul data-type="taskList"><li data-type="taskItem" data-checked="true">Done</li><li data-type="taskItem" data-checked="false">Open</li></ul>',
    );
  });

  it('reads <image> and its end tag as the image element the browser reads', () => {
    expect(sanitizeImportedHtml(`<image src="${PNG}"></image>`)).toBe(`<img src="${PNG}">`);
  });

  it('keeps the text of a <textarea> as text', () => {
    expect(sanitizeImportedHtml('<textarea rows="3">a < b & c</textarea>')).toBe('a &lt; b &amp; c');
  });

  it('drops the rest of the document from an unclosed <style>', () => {
    expect(sanitizeImportedHtml('<p>Kept</p><style>p{color:red}<p>Lost</p>')).toBe('<p>Kept</p>');
  });
});

describe('hostile sizes', () => {
  it('finishes a deeply nested SVG whose end tags match nothing', () => {
    const payload = `<svg>${'<g>'.repeat(300_000)}${'</rect>'.repeat(300_000)}</svg><p>Kept</p>`;
    expect(sanitizeImportedHtml(payload)).toBe('<p>Kept</p>');
  });

  it('finishes a document of lists that never close', () => {
    // Each unclosed `<ul>` would make the task-list pass search the rest of the document again.
    const open = '<ul>'.repeat(150_000);
    const item = '<ul><li><input type="checkbox"> item</li></ul>';
    // The list that owns the item is the one that opened last; the others stay as they are.
    expect(sanitizeImportedHtml(`${open}${item}`)).toBe(
      `${open}<ul data-type="taskList"><li data-type="taskItem" data-checked="false">item</li></ul>`,
    );
  });
});
