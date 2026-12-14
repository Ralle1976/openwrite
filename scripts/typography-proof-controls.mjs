/**
 * scripts/typography-proof-controls.mjs — the behaviour half of the typography proof
 *
 * scripts/visual-proof.mjs proves that the typography bar formats one word, and
 * scripts/typography-proof-helpers.mjs that it reads and changes the whole
 * selection. Checked here is how the bar behaves around that: what it does to
 * the keyboard focus, what it shows for a colour, where it refuses instead of
 * accepting a change that would never show, and what stays off the printed
 * page. Everything meets the built app through the DOM, the mouse and the
 * keyboard, with nothing imported from the code under proof.
 */

import { demand, findPlainWord, settle } from './typography-proof-helpers.mjs';

const SIZE_SELECT = '#ow-font-size';
const LINE_HEIGHT_SELECT = '#ow-line-height';
const TEXT_COLOUR = '#ow-text-color';

/** Controls by id or title: those that change characters, and those that change the block. */
const CHARACTER = [
  'ow-font-family',
  'ow-font-size',
  'ow-text-color',
  'ow-highlight-color',
  'Remove text colour',
  'Remove highlight',
];
const LAYOUT = ['Align left', 'Align centre', 'Align right', 'Justify', 'ow-line-height'];

/** A word whose block has no formatting of its own and is no list item or table cell. */
const PLAIN_PARAGRAPH = 'span[style], h1, h2, h3, h4, li, th, td, p[style]';

// The readers below run in the page: they are handed over as source and can
// use nothing from this module.

/** Which controls of the bar are disabled, by id or title. */
const readDisabled = () =>
  Object.fromEntries(
    Array.from(
      document.querySelectorAll('.ow-typography-bar select, .ow-typography-bar button, .ow-typography-bar input'),
    ).map((control) => [control.id || control.title, control.disabled]),
  );

/** What has the focus: the editor is reported by name, anything else by its id. */
const readFocus = () =>
  document.activeElement?.classList.contains('ProseMirror')
    ? 'editor'
    : (document.activeElement?.id ?? document.activeElement?.className ?? '');

/** The block around the caret and the pressed state the left button reports. */
const readCaretBlock = () => {
  const block = window.getSelection().anchorNode?.parentElement?.closest('p, h1, h2, h3, pre');
  const left = document.querySelector('.ow-typography-bar button[title="Align left"]');
  return {
    blockStyle: block?.getAttribute('style') ?? null,
    leftPressed: left?.getAttribute('aria-pressed'),
  };
};

/** Report a new colour the way the open colour dialog does: live, without a commit. */
const reportLiveColour = ([selector, value]) => {
  const input = document.querySelector(selector);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
};

/** Text colour of a styled word and what the colour field shows and announces for it. */
const readColourField = ([selector, word]) => {
  const span = Array.from(document.querySelectorAll('.ow-prose span[style]')).find((el) => el.textContent === word);
  const field = document.querySelector(`label[for="${selector.slice(1)}"]`);
  const indicator = field?.querySelector('.ow-color-indicator');
  const style = indicator ? getComputedStyle(indicator) : null;
  return {
    wordColour: span ? getComputedStyle(span).color : null,
    indicator: style?.backgroundColor ?? null,
    indicatorImage: style?.backgroundImage ?? '',
    label: document.querySelector(selector).getAttribute('aria-label'),
  };
};

/** Select one plain word. Browser click counts carry over from the clicks before, so a double click is not used here. */
const selectWord = (word) => {
  const root = document.querySelector('.ow-prose');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement.closest('span[style], h1, h2, h3, h4, li, th, td, p[style]')) continue;
    const match = new RegExp(`\\b${word}\\b`).exec(node.textContent ?? '');
    if (!match) continue;
    const range = document.createRange();
    range.setStart(node, match.index);
    range.setEnd(node, match.index + word.length);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }
  return false;
};

/** Select from the start of a styled word to the end of the next plain word after it. */
const selectStyledToNextPlain = (word) => {
  const root = document.querySelector('.ow-prose');
  const span = Array.from(root.querySelectorAll('span[style]')).find((el) => el.textContent === word);
  if (!span?.firstChild) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  let after = false;
  let target;
  while ((node = walker.nextNode())) {
    if (node.parentElement === span) {
      after = true;
      continue;
    }
    if (!after || node.parentElement.closest('span[style], h1, h2, h3, h4, li, th, td')) continue;
    const match = /[A-Za-z]{5,}/.exec(node.textContent ?? '');
    if (!match) continue;
    target = { node, end: match.index + match[0].length, word: match[0] };
    break;
  }
  if (!target) return null;
  const range = document.createRange();
  range.setStart(span.firstChild, 0);
  range.setEnd(target.node, target.end);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  return { second: target.word };
};

/** Select from the start of a heading into the paragraph that follows it. */
const selectHeadingIntoParagraph = () => {
  const firstText = (element) => document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode();
  const heading = Array.from(document.querySelectorAll('.ow-prose h1, .ow-prose h2, .ow-prose h3')).find(
    (element) =>
      element.nextElementSibling?.tagName === 'P' && firstText(element.nextElementSibling)?.textContent.trim(),
  );
  if (!heading) return null;
  const paragraph = heading.nextElementSibling;
  const range = document.createRange();
  range.setStart(firstText(heading), 0);
  range.setEnd(firstText(paragraph), Math.min(4, firstText(paragraph).textContent.length));
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  return { heading: heading.textContent, paragraph: paragraph.textContent.slice(0, 12) };
};

/** Computed alignment and line ratio of the heading and the paragraph, found again by their text. */
const readBlocks = ([heading, paragraph]) => {
  const find = (text) =>
    Array.from(document.querySelectorAll('.ow-prose h1, .ow-prose h2, .ow-prose h3, .ow-prose p')).find((element) =>
      element.textContent.startsWith(text.slice(0, 12)),
    );
  const styleOf = (element) => {
    if (!element) return null;
    const style = getComputedStyle(element);
    return {
      align: style.textAlign,
      lineRatio: Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize),
    };
  };
  return { heading: styleOf(find(heading)), paragraph: styleOf(find(paragraph)) };
};

const refused = (state, keys) => keys.every((key) => state[key] === true);
const offered = (state, keys) => keys.every((key) => state[key] === false);

/** Put the focus back into the document so Undo and typing reach the editor. */
const focusEditor = (page) => page.evaluate(() => document.querySelector('.ow-prose').focus());

/**
 * Runs after the selection proof on a wide English page. Every step puts the
 * document back the way it found it.
 */
export async function proveTypographyControls(page) {
  await page.evaluate(() => {
    const scroller = document.querySelector('.ow-canvas-scroll');
    if (scroller) scroller.scrollTop = 0;
  });
  await settle(page);

  // 1. A paragraph without an alignment is left aligned already: the button says so,
  //    and clicking it writes nothing into the document.
  const plain = await page.evaluate(findPlainWord, [PLAIN_PARAGRAPH]);
  demand('plain word found', { plain: Boolean(plain) }, { plain });
  await page.mouse.click(plain.x, plain.y);
  await settle(page);
  const beforeLeft = await page.evaluate(readCaretBlock);
  await page.click('button[title="Align left"]');
  await settle(page);
  const afterLeft = await page.evaluate(readCaretBlock);
  demand(
    'left on an unformatted paragraph',
    {
      shownPressed: beforeLeft.leftPressed === 'true',
      nothingWritten: afterLeft.blockStyle === beforeLeft.blockStyle,
    },
    { beforeLeft, afterLeft },
  );

  //    Nor does the click push an undo step: a redo that is possible before stays possible.
  const redoReady = () => page.evaluate(() => document.querySelector('button[title^="Redo"]').disabled === false);
  await focusEditor(page);
  await page.keyboard.type('x');
  await page.keyboard.press('Control+z');
  await settle(page);
  const redoBefore = await redoReady();
  await page.click('button[title="Align left"]');
  await settle(page);
  const redoAfter = await redoReady();
  demand('left does not push an undo step', { redoWasReady: redoBefore, redoStaysReady: redoAfter }, { redoBefore, redoAfter });

  // 2. The bar is application chrome: the printed page carries the document only.
  await page.emulateMedia({ media: 'print' });
  const print = await page.evaluate(() => {
    const shown = (selector) => getComputedStyle(document.querySelector(selector)).display !== 'none';
    return {
      typographyBar: shown('.ow-typography-bar'),
      toolbar: shown('.ow-toolbar'),
      document: shown('.ow-prose'),
    };
  });
  await page.emulateMedia({ media: 'screen' });
  demand(
    'printed page',
    { barHidden: !print.typographyBar, toolbarHidden: !print.toolbar, documentPrints: print.document },
    print,
  );

  // 3. The colour field shows that it has the focus.
  await page.focus(TEXT_COLOUR);
  const ring = await page.evaluate(
    () => getComputedStyle(document.querySelector('label[for="ow-text-color"]')).outlineStyle,
  );
  demand('focus ring on the colour field', { visible: ring !== 'none' }, { ring });
  await page.mouse.click(plain.x, plain.y);
  await settle(page);

  // 4. A list served with the keyboard keeps the focus, so the arrow keys go on picking values.
  await page.focus(SIZE_SELECT);
  const picks = [];
  for (let step = 0; step < 2; step += 1) {
    await page.keyboard.press('ArrowDown');
    await settle(page);
    picks.push(
      await page.evaluate(() => ({
        value: document.querySelector('#ow-font-size').value,
        focus: document.activeElement?.id ?? '',
      })),
    );
  }
  demand(
    'list served with the keyboard',
    {
      firstPick: picks[0].value !== '',
      focusKept: picks.every((pick) => pick.focus === 'ow-font-size'),
      secondPick: picks[1].value !== picks[0].value,
    },
    picks,
  );
  await page.selectOption(SIZE_SELECT, '');
  await page.mouse.click(plain.x, plain.y);
  await settle(page);

  //    A list opened with the pointer hands the focus back, so typing goes on in the document.
  await page.focus(SIZE_SELECT);
  await page.dispatchEvent(SIZE_SELECT, 'pointerdown', { pointerType: 'mouse', button: 0 });
  //    The list must really own the focus before the pick, otherwise handing it back proves nothing.
  const openedOn = await page.evaluate(readFocus);
  await page.selectOption(SIZE_SELECT, '12');
  await settle(page);
  const pointerFocus = await page.evaluate(readFocus);
  demand(
    'list opened with the pointer',
    { listOwnedTheFocus: openedOn === 'ow-font-size', focusBackInDocument: pointerFocus === 'editor' },
    { openedOn, pointerFocus },
  );
  await page.selectOption(SIZE_SELECT, '');
  await page.mouse.click(plain.x, plain.y);
  await settle(page);

  // 5. The colour dialog reports every move live: the document follows at once while
  //    the dialog keeps the focus, and gets the focus back once the dialog is closed.
  const wordSelected = await page.evaluate(selectWord, plain.word);
  await settle(page);
  await page.focus(TEXT_COLOUR);
  await page.evaluate(reportLiveColour, [TEXT_COLOUR, '#00a65a']);
  await settle(page);
  const live = {
    ...(await page.evaluate(readColourField, [TEXT_COLOUR, plain.word])),
    selected: await page.evaluate(() => window.getSelection().toString()),
    focus: await page.evaluate(readFocus),
  };
  await page.dispatchEvent(TEXT_COLOUR, 'change');
  await settle(page);
  const committed = await page.evaluate(readFocus);
  demand(
    'colour reported live',
    {
      wordSelected: wordSelected === true,
      colourApplied: live.wordColour === 'rgb(0, 166, 90)',
      indicatorShowsColour: live.indicator === 'rgb(0, 166, 90)',
      dialogKeepsFocus: live.focus === 'ow-text-color',
      focusBackWhenClosed: committed === 'editor',
    },
    { live, committed },
  );

  // 6. A colour that differs inside the selection is announced as mixed and drawn hatched.
  const mixed = await page.evaluate(selectStyledToNextPlain, plain.word);
  await settle(page);
  const mixedField = await page.evaluate(readColourField, [TEXT_COLOUR, plain.word]);
  demand(
    'mixed colour',
    {
      selectionFound: Boolean(mixed),
      wordStillColoured: mixedField.wordColour === 'rgb(0, 166, 90)',
      announced: Boolean(mixedField.label?.includes('Mixed')),
      drawnHatched: mixedField.indicatorImage.includes('repeating-linear-gradient'),
    },
    { mixed, mixedField },
  );
  await page.click('button[title="Remove text colour"]');
  await settle(page);

  // 7. Alignment and line spacing reach every paragraph and heading inside the selection.
  const range = await page.evaluate(selectHeadingIntoParagraph);
  await settle(page);
  demand('heading followed by a paragraph found', { range: Boolean(range) }, { range });
  await page.click('button[title="Align centre"]');
  await page.selectOption(LINE_HEIGHT_SELECT, '2');
  await settle(page);
  const blocks = await page.evaluate(readBlocks, [range.heading, range.paragraph]);
  demand(
    'heading and paragraph in one selection',
    {
      headingCentred: blocks.heading?.align === 'center',
      paragraphCentred: blocks.paragraph?.align === 'center',
      headingSpacing: Math.abs((blocks.heading?.lineRatio ?? 0) - 2) < 0.01,
      paragraphSpacing: Math.abs((blocks.paragraph?.lineRatio ?? 0) - 2) < 0.01,
    },
    { range, blocks },
  );
  await focusEditor(page);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await settle(page);

  // 8. Inline code keeps its fixed font and colour: the bar refuses character formatting there.
  await page.evaluate(() => {
    const scroller = document.querySelector('.ow-canvas-scroll');
    if (scroller) scroller.scrollTop = 0;
  });
  const codeWord = await page.evaluate(findPlainWord, [PLAIN_PARAGRAPH]);
  await page.mouse.dblclick(codeWord.x, codeWord.y);
  await settle(page);
  await page.keyboard.press('Control+e');
  await settle(page);
  const inlineCode = await page.evaluate(readDisabled);
  demand(
    'inline code',
    { characterRefused: refused(inlineCode, CHARACTER), layoutStillOffered: offered(inlineCode, LAYOUT) },
    inlineCode,
  );
  await page.keyboard.press('Control+z');
  await settle(page);

  // 9. A code block takes no character formatting and is no paragraph: nothing is offered.
  await page.mouse.click(codeWord.x, codeWord.y);
  await settle(page);
  await page.click('button[title="Code Block"]');
  await settle(page);
  const codeBlock = await page.evaluate(readDisabled);
  demand('code block', { everythingRefused: refused(codeBlock, [...CHARACTER, ...LAYOUT]) }, codeBlock);
  await page.keyboard.press('Control+z');
  await settle(page);

  // 10. A block that is not text, here the divider, has nothing the bar could change.
  await page.mouse.click(codeWord.x, codeWord.y);
  await settle(page);
  await page.click('button[title="Horizontal Divider"]');
  await settle(page);
  await page.click('.ow-prose hr');
  await settle(page);
  const divider = await page.evaluate(readDisabled);
  demand('selected divider', { everythingRefused: refused(divider, [...CHARACTER, ...LAYOUT]) }, divider);
  await focusEditor(page);
  await page.keyboard.press('Control+z');
  await settle(page);
}
