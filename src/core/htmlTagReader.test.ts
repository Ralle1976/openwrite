import { describe, expect, it } from 'vitest';
import { tokenizeHtml } from './htmlScanner';

const read = (html: string) => [...tokenizeHtml(html)];
const tag = (html: string) => read(html)[0];
const paragraph = [
  { kind: 'startTag', name: 'p', attrs: [], selfClosing: false },
  { kind: 'text', raw: 'x' },
  { kind: 'endTag', name: 'p' },
];

describe('tokenizeHtml', () => {
  describe('attribute states', () => {
    it('lets a quoted value hold `>` and `/`', () => {
      expect(tag('<a title="a>b/c" href=\'/d\'>')).toMatchObject({
        kind: 'startTag',
        name: 'a',
        attrs: [
          { name: 'title', raw: 'a>b/c', hasValue: true },
          { name: 'href', raw: '/d', hasValue: true },
        ],
      });
    });

    it('ends an unquoted value at whitespace or `>` only', () => {
      expect(tag('<img src=x/y title=a"b onerror=c>')).toMatchObject({
        attrs: [
          { name: 'src', raw: 'x/y', hasValue: true },
          { name: 'title', raw: 'a"b', hasValue: true },
          { name: 'onerror', raw: 'c', hasValue: true },
        ],
      });
    });

    it('reads a `/` before an attribute as the start of that attribute', () => {
      expect(tag('<img/src="x"/onerror=y>')).toMatchObject({
        selfClosing: false,
        attrs: [
          { name: 'src', raw: 'x', hasValue: true },
          { name: 'onerror', raw: 'y', hasValue: true },
        ],
      });
    });

    it('reads a self-closing mark', () => {
      expect(tag('<br />')).toMatchObject({ name: 'br', selfClosing: true });
    });

    it('keeps the first of two attributes with the same name', () => {
      expect(tag('<a href="/a" href="/b">')).toMatchObject({ attrs: [{ name: 'href', raw: '/a', hasValue: true }] });
    });

    it('tells a bare attribute from one with an empty value', () => {
      expect(tag('<input type="checkbox" checked disabled="">')).toMatchObject({
        attrs: [
          { name: 'type', raw: 'checkbox', hasValue: true },
          { name: 'checked', raw: '', hasValue: false },
          { name: 'disabled', raw: '', hasValue: true },
        ],
      });
    });

    it('gives an attribute with no value an empty one, and ends the tag there', () => {
      expect(read('<a href=>x')).toEqual([
        { kind: 'startTag', name: 'a', attrs: [{ name: 'href', raw: '', hasValue: true }], selfClosing: false },
        { kind: 'text', raw: 'x' },
      ]);
    });

    it('reads a tag name until whitespace, `/` or `>`', () => {
      expect(tag('<img=x onerror=y>')).toMatchObject({ name: 'img=x' });
    });

    it('reads a vertical tab as part of a name or a value, not as whitespace', () => {
      expect(tag('<img src=x\vonerror=y title=a\vb>')).toMatchObject({
        attrs: [
          { name: 'src', raw: 'x\vonerror=y', hasValue: true },
          { name: 'title', raw: 'a\vb', hasValue: true },
        ],
      });
      expect(tag('<img\vxsrc=y>')).toMatchObject({ name: 'img\vxsrc=y' });
    });

    it('emits nothing for a tag that does not close before the input ends', () => {
      expect(read('<p>Kept</p><img src=x onerror=')).toEqual([
        { kind: 'startTag', name: 'p', attrs: [], selfClosing: false },
        { kind: 'text', raw: 'Kept' },
        { kind: 'endTag', name: 'p' },
      ]);
      expect(read('<img src="x')).toEqual([]);
    });
  });

  describe('raw text and foreign content', () => {
    it('ends a raw-text element at its own end tag, never at a quote', () => {
      expect(read('<style>a"</style>x</style>')).toEqual([
        { kind: 'raw', name: 'style', raw: 'a"' },
        { kind: 'text', raw: 'x' },
        { kind: 'endTag', name: 'style' },
      ]);
    });

    it('does not acknowledge a self-closing mark on a raw-text element', () => {
      expect(read('<style/><b>x</b>')).toEqual([{ kind: 'raw', name: 'style', raw: '<b>x</b>' }]);
    });

    it('reads <plaintext> to the end of the input', () => {
      expect(read('<plaintext><b>x</b>')).toEqual([{ kind: 'raw', name: 'plaintext', raw: '<b>x</b>' }]);
    });

    it('skips a foreign subtree, self-closing marks and CDATA included', () => {
      expect(read('<svg><rect width="1"/><g><![CDATA[</svg>]]></g></svg><p>x</p>')).toEqual([
        { kind: 'foreign', name: 'svg' },
        ...paragraph,
      ]);
    });

    it('skips a self-closing foreign root', () => {
      expect(read('<svg/><p>x</p>')).toEqual([{ kind: 'foreign', name: 'svg' }, ...paragraph]);
    });

    it('leaves foreign content at an HTML element that takes the parser back out', () => {
      expect(read('<svg><g><p>x</p></svg>')).toEqual([
        { kind: 'foreign', name: 'svg' },
        ...paragraph,
        { kind: 'endTag', name: 'svg' },
      ]);
    });

    it('leaves at </br> and </p>, with nothing of that kind open', () => {
      expect(read('<svg></br><p>x</p></svg>')).toEqual([
        { kind: 'foreign', name: 'svg' },
        { kind: 'endTag', name: 'br' },
        ...paragraph,
        { kind: 'endTag', name: 'svg' },
      ]);
      expect(read('<svg><g></p></svg><p>x</p>')).toEqual([
        { kind: 'foreign', name: 'svg' },
        { kind: 'endTag', name: 'p' },
        { kind: 'endTag', name: 'svg' },
        ...paragraph,
      ]);
    });

    it('stays inside for any other end tag with nothing of that kind open', () => {
      expect(read('<svg><g></div></svg><p>x</p>')).toEqual([{ kind: 'foreign', name: 'svg' }, ...paragraph]);
    });

    it('ends at the end tag of an element only when that element is open', () => {
      expect(read('<svg><g><g></g></svg><p>x</p>')).toEqual([{ kind: 'foreign', name: 'svg' }, ...paragraph]);
      expect(read('<svg></g><p>x</p>')).toEqual([{ kind: 'foreign', name: 'svg' }, ...paragraph]);
    });

    it('leaves at an HTML start tag, whatever its self-closing mark says', () => {
      expect(read('<svg><p/><img src="x"/></svg>')).toEqual([
        { kind: 'foreign', name: 'svg' },
        { kind: 'startTag', name: 'p', attrs: [], selfClosing: true },
        { kind: 'startTag', name: 'img', attrs: [{ name: 'src', raw: 'x', hasValue: true }], selfClosing: true },
        { kind: 'endTag', name: 'svg' },
      ]);
    });

    it('leaves at a <font> that carries color, face or size', () => {
      expect(read('<svg><font face="a"/></svg><p>x</p>')).toEqual([
        { kind: 'foreign', name: 'svg' },
        { kind: 'startTag', name: 'font', attrs: [{ name: 'face', raw: 'a', hasValue: true }], selfClosing: true },
        { kind: 'endTag', name: 'svg' },
        ...paragraph,
      ]);
      expect(read('<svg><font id="a"/></svg><p>x</p>')).toEqual([{ kind: 'foreign', name: 'svg' }, ...paragraph]);
    });
  });

  describe('comments', () => {
    it.each([
      ['a comment', '<!-- a --><b>x</b>'],
      ['a comment closed by --!>', '<!-- a --!><b>x</b>'],
      ['a comment that closes at its own dashes', '<!--><b>x</b>'],
      ['a comment that closes at three dashes', '<!---><b>x</b>'],
      ['a bogus comment', '<!foo <b --><b>x</b>'],
      ['a processing instruction', '<?xml ?><b>x</b>'],
      ['a doctype', '<!DOCTYPE html><b>x</b>'],
      ['an end tag with no name', '</><b>x</b>'],
    ])('skips %s', (_case, html) => {
      expect(read(html)).toEqual([
        { kind: 'startTag', name: 'b', attrs: [], selfClosing: false },
        { kind: 'text', raw: 'x' },
        { kind: 'endTag', name: 'b' },
      ]);
    });
  });

  describe('names and characters', () => {
    it('reads a `<` that opens nothing as a character', () => {
      expect(read('a < b <3 c')).toEqual([
        { kind: 'text', raw: 'a ' },
        { kind: 'text', raw: '<' },
        { kind: 'text', raw: ' b ' },
        { kind: 'text', raw: '<' },
        { kind: 'text', raw: '3 c' },
      ]);
    });

    it('lower-cases names and attribute names, and leaves values as written', () => {
      expect(tag('<DIV CLASS="A&B" Data-X=\'Y\'>')).toMatchObject({
        name: 'div',
        attrs: [
          { name: 'class', raw: 'A&B', hasValue: true },
          { name: 'data-x', raw: 'Y', hasValue: true },
        ],
      });
    });

    it('turns a NUL into U+FFFD', () => {
      expect(read('<scr\0ipt>alert(1)</scr\0ipt>')).toEqual([
        { kind: 'startTag', name: 'scr\ufffdipt', attrs: [], selfClosing: false },
        { kind: 'text', raw: 'alert(1)' },
        { kind: 'endTag', name: 'scr\ufffdipt' },
      ]);
    });
  });
});
