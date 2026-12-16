/**
 * scripts/help-proof-captions.mjs — the captions a film draws
 *
 * `activeCues` of a track names the captions of the time a film is at. What
 * the film draws is another matter: the boxes are in a tree of the browser's
 * own that the page cannot read, and a seek that sets out inside one caption
 * and lands in another can leave the first box on the film for as long as the
 * second lasts — whether or not the track counts it. The debugger of
 * Chromium reads that tree; the proof looks there before it believes a
 * screenshot. The proof runs Chromium, so no other browser is looked into.
 */

/**
 * The texts of the caption boxes on the film `selector` names, in the order
 * the browser stacked them.
 */
export async function drawnCaptions(page, selector) {
  const cdp = await page.context().newCDPSession(page);
  // The debugger names a part of that tree as an attribute, `pseudo`.
  const pseudo = (node) => {
    const at = (node.attributes ?? []).indexOf('pseudo');
    return at === -1 ? '' : node.attributes[at + 1];
  };
  const text = (node) =>
    node.nodeType === 3 ? node.nodeValue : (node.children ?? []).map(text).join('');
  const boxes = (node) => [
    ...(pseudo(node) === 'cue' ? [text(node)] : []),
    ...(node.children ?? []).flatMap(boxes),
    ...(node.shadowRoots ?? []).flatMap(boxes),
  ];
  try {
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    const { node } = await cdp.send('DOM.describeNode', { nodeId, depth: -1, pierce: true });
    return boxes(node);
  } finally {
    await cdp.detach();
  }
}
