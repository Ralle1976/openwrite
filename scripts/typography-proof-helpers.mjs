/**
 * scripts/typography-proof-helpers.mjs — the selection half of the typography proof
 *
 * scripts/visual-proof.mjs proves that the typography bar formats one word. What
 * is checked here is what separates a toolbar from a formatting brush: the bar
 * reads and changes the whole selection and leaves untouched what the user did
 * not pick. Everything meets the built app through the DOM, the mouse and the
 * keyboard, with nothing imported from the code under proof.
 */

const FONT_SELECT = '#ow-font-family';
const SIZE_SELECT = '#ow-font-size';
const LINE_HEIGHT_SELECT = '#ow-line-height';

// The readers below run in the page: they are handed over as source and can
// use nothing from this module.

/**
 * Computed style of a styled run found by its text: exactly, containing it, or
 * being the word with one character typed anywhere into it.
 */
const readRun = ([text, match = 'exact']) => {
  const found = (run) => {
    if (match === 'contains') return run.includes(text);
    if (match === 'typed') {
      return (
        run.length === text.length + 1 &&
        Array.from(run, (_, index) => run.slice(0, index) + run.slice(index + 1)).includes(text)
      );
    }
    return run === text;
  };
  const span = Array.from(document.querySelectorAll('.ow-prose span[style]')).find((el) =>
    found(el.textContent),
  );
  if (!span) return null;
  const style = getComputedStyle(span);
  const block = getComputedStyle(span.closest('p'));
  return {
    text: span.textContent,
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    blockSize: block.fontSize,
    color: style.color,
    highlight: style.backgroundColor,
    lineRatio: Number.parseFloat(block.lineHeight) / Number.parseFloat(block.fontSize),
  };
};

/** What the three selects of the bar show. */
const readBar = () => ({
  font: document.querySelector('#ow-font-family').value,
  fontLabel: document.querySelector('#ow-font-family').selectedOptions[0]?.textContent ?? '',
  size: document.querySelector('#ow-font-size').value,
  sizeLabel: document.querySelector('#ow-font-size').selectedOptions[0]?.textContent ?? '',
  lineHeight: document.querySelector('#ow-line-height').value,
});

/** The text the page has selected right now. */
const selectedText = () => window.getSelection().toString();

/**
 * Centre of an unstyled word in a paragraph that lies inside the viewport, so a
 * double-click on it selects exactly that word. `avoid` names the ancestors a
 * word must not have; `notWord` is a word to skip.
 */
export const findPlainWord = ([
  avoid = 'span[style], h1, h2, h3, h4, li, th, td',
  notWord = '',
] = []) => {
  const walker = document.createTreeWalker(document.querySelector('.ow-prose'), NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement.closest(avoid)) continue;
    const match = /[A-Za-z]{5,}/.exec(node.textContent ?? '');
    if (!match || match[0] === notWord) continue;
    const range = document.createRange();
    range.setStart(node, match.index);
    range.setEnd(node, match.index + match[0].length);
    const rect = range.getBoundingClientRect();
    // Clear of the bars on top and of the status bar below.
    if (rect.width === 0 || rect.top < 200 || rect.bottom > window.innerHeight - 60) continue;
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, word: match[0] };
  }
  return null;
};

/** Centre of a styled word, to select it with a double-click. */
const findStyledWord = (text) => {
  const span = Array.from(document.querySelectorAll('.ow-prose span[style]')).find(
    (el) => el.textContent === text,
  );
  const rect = span?.getBoundingClientRect();
  return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
};

/** Scroll a styled word into the middle of the viewport, clear of the bars on top. */
const scrollStyledWordIntoView = (text) => {
  const span = Array.from(document.querySelectorAll('.ow-prose span[style]')).find(
    (el) => el.textContent === text,
  );
  span?.scrollIntoView({ block: 'center' });
};

/** Select from the start of the first of two styled words to the end of the other. */
const selectAcross = ([a, b]) => {
  const span = (text) =>
    Array.from(document.querySelectorAll('.ow-prose span[style]')).find((el) => el.textContent === text);
  const [first, last] =
    span(a).compareDocumentPosition(span(b)) & Node.DOCUMENT_POSITION_FOLLOWING
      ? [span(a), span(b)]
      : [span(b), span(a)];
  const range = document.createRange();
  range.setStart(first.firstChild, 0);
  range.setEnd(last.firstChild, last.firstChild.textContent.length);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
};

/** Paste styled text the way a copy from another page arrives. */
const pasteStyled = ([html, plain]) => {
  const data = new DataTransfer();
  data.setData('text/html', html);
  data.setData('text/plain', plain);
  document
    .querySelector('.ow-prose')
    .dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
};

export const settle = (page) => page.waitForTimeout(120);

/**
 * Throw with everything needed to see which expectation failed and why.
 */
export function demand(step, checks, detail) {
  const failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  if (failed.length > 0) {
    throw new Error(`Typography proof failed at "${step}" (${failed.join(', ')}): ${JSON.stringify(detail)}`);
  }
}

/**
 * Runs after the bar formatted one word. `first` is the text of that word; it
 * ends with that word selected again, so the bar shows its formatting.
 */
export async function proveTypographySelection(page, first) {
  const readFirst = () => page.evaluate(readRun, [first]);
  const firstRun = await readFirst();
  demand('start', { firstRunExists: Boolean(firstRun) }, { first });

  // Line spacing "Default" removes the spacing instead of writing NaN into the paragraph.
  await page.selectOption(LINE_HEIGHT_SELECT, '2');
  await settle(page);
  const doubled = await readFirst();
  await page.selectOption(LINE_HEIGHT_SELECT, '');
  await settle(page);
  const defaultSpacing = await readFirst();
  const defaultBar = await page.evaluate(readBar);
  await page.selectOption(LINE_HEIGHT_SELECT, '1.5');
  await settle(page);
  demand(
    'line spacing reset',
    {
      doubled: Math.abs((doubled?.lineRatio ?? 0) - 2) < 0.01,
      defaultRestored: Math.abs((defaultSpacing?.lineRatio ?? 0) - 2) > 0.2,
      selectCleared: defaultBar.lineHeight === '',
    },
    { doubled, defaultSpacing, defaultBar },
  );

  // The eraser next to the highlight removes the highlight only.
  await page.click('button[title="Remove highlight"]');
  await settle(page);
  const erased = await readFirst();
  await page.fill('#ow-highlight-color', '#ffd166');
  await settle(page);
  demand(
    'highlight eraser',
    {
      runFound: Boolean(erased),
      highlightGone: erased?.highlight === 'rgba(0, 0, 0, 0)',
      colourKept: erased?.color === firstRun.color,
      fontKept: erased?.fontFamily === firstRun.fontFamily,
      sizeKept: erased?.fontSize === firstRun.fontSize,
    },
    erased,
  );

  // A second word gets another font, then both are selected together.
  const spot = await page.evaluate(findPlainWord);
  demand('second word found', { spot: Boolean(spot) }, { spot });
  await page.mouse.dblclick(spot.x, spot.y);
  await settle(page);
  demand(
    'second word selected by double-click',
    { selection: (await page.evaluate(selectedText)) === spot.word },
    { spot },
  );
  await page.selectOption(FONT_SELECT, 'Arial');
  await settle(page);
  const second = spot.word;
  const secondRun = await page.evaluate(readRun, [second]);
  demand(
    'second font',
    {
      arial: secondRun?.fontFamily.includes('Arial'),
      blockSize: secondRun?.fontSize === secondRun?.blockSize,
    },
    secondRun,
  );

  await page.evaluate(selectAcross, [first, second]);
  await page
    .waitForFunction(
      ([font, size]) =>
        document.querySelector(font).value === 'mixed' && document.querySelector(size).value === 'mixed',
      [FONT_SELECT, SIZE_SELECT],
      { timeout: 3000 },
    )
    .catch(() => {});
  const mixedBar = await page.evaluate(readBar);
  demand(
    'mixed selection',
    {
      fontReportedMixed: mixedBar.fontLabel === 'Mixed',
      sizeReportedMixed: mixedBar.sizeLabel === 'Mixed',
    },
    mixedBar,
  );

  // One property for the whole selection: every run keeps its own font and size.
  await page.fill('#ow-text-color', '#c0392b');
  await settle(page);
  const [firstAfter, secondAfter] = await Promise.all([
    readFirst(),
    page.evaluate(readRun, [second]),
  ]);
  demand(
    'one property across a mixed selection',
    {
      runsFound: Boolean(firstAfter && secondAfter),
      firstFontKept: firstAfter?.fontFamily === firstRun.fontFamily,
      firstSizeKept: firstAfter?.fontSize === firstRun.fontSize,
      secondFontKept: Boolean(secondAfter?.fontFamily.includes('Arial')),
      secondSizeKept: secondAfter?.fontSize === secondRun?.blockSize,
      secondColoured: Boolean(secondAfter && firstAfter && secondAfter.color === firstAfter.color),
    },
    { firstAfter, secondAfter },
  );

  // At a collapsed caret the bar shows the surrounding style, and text typed there gets it.
  // A click within the multi-click interval of the double-click above would
  // select the whole paragraph, so the interval is let to pass.
  await page.waitForTimeout(600);
  await page.mouse.click(spot.x, spot.y);
  await settle(page);
  const caretBar = await page.evaluate(readBar);
  await page.keyboard.type('X');
  await settle(page);
  const typed = await page.evaluate(readRun, [second, 'typed']);
  await page.keyboard.press('Backspace');
  await settle(page);
  demand(
    'collapsed caret',
    {
      surroundingFont: caretBar.font === 'Arial',
      surroundingSize: caretBar.size === '',
      oneCharacterTyped: typed?.text.length === second.length + 1,
      typedFont: typed?.fontFamily.includes('Arial') ?? false,
      typedColour: typed?.color === firstAfter.color,
      typedSize: typed?.fontSize === typed?.blockSize,
    },
    { caretBar, typed },
  );

  // A value the lists do not offer stays visible instead of reading "Default".
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Space');
  await page.evaluate(pasteStyled, [
    '<span style="font-family: Garamond; font-size: 14.5pt">Garamond</span>',
    'Garamond',
  ]);
  await page.keyboard.press('Control+Shift+ArrowLeft');
  await settle(page);
  const pastedSelection = await page.evaluate(selectedText);
  demand('pasted word selected', { selection: pastedSelection === 'Garamond' }, { pastedSelection });
  const pastedBar = await page.evaluate(readBar);
  demand(
    'value the lists do not offer',
    {
      fontShown: pastedBar.font === 'Garamond' && pastedBar.fontLabel === 'Garamond',
      sizeShown: pastedBar.size === '14.5' && pastedBar.sizeLabel === '14.5',
    },
    pastedBar,
  );
  // The pasted word and the space before it go away again.
  await page.keyboard.press('Backspace');
  await settle(page);
  await page.keyboard.press('Backspace');
  await settle(page);

  // Back to the first word, so the bar shows its formatting.
  await page.evaluate(scrollStyledWordIntoView, first);
  await settle(page);
  const home = await page.evaluate(findStyledWord, first);
  await page.mouse.dblclick(home.x, home.y);
  await settle(page);
  const homeSelection = await page.evaluate(selectedText);
  demand('first word selected again', { selection: homeSelection === first }, { homeSelection });
}
