/**
 * scripts/select-fit.mjs — tells whether a native <select> can show every option in full.
 *
 * Chromium reports scrollWidth === clientWidth for a select whose option text
 * is cut off, so the overflow check of the chrome surfaces cannot see it. The
 * probe renders an identical, unbounded copy of the control: a control narrower
 * than that copy cuts at least one of its options.
 */

/**
 * Selects matching `selector` that are narrower than their widest option.
 * Returns `[]` when every control shows every option in full. Throws when
 * fewer than `minimum` visible selects were measured, so a gate that uses
 * this probe cannot pass on a page that renders none.
 */
export async function clippedSelects(page, selector, minimum) {
  const { inspected, clipped } = await page.evaluate((scope) => {
    const out = [];
    let inspected = 0;
    for (const select of document.querySelectorAll(scope)) {
      const width = select.getBoundingClientRect().width;
      if (width === 0 || select.options.length === 0) continue;
      inspected += 1;
      const probe = select.cloneNode(true);
      // "auto" is rejected for max-width, "none" is the unbounded value.
      probe.style.width = 'auto';
      probe.style.minWidth = '0';
      probe.style.maxWidth = 'none';
      probe.style.position = 'absolute';
      probe.style.visibility = 'hidden';
      select.parentElement.appendChild(probe);
      const needed = probe.getBoundingClientRect().width;
      probe.remove();
      if (needed > width + 0.5) {
        out.push({
          id: select.id,
          needed: Math.round(needed * 10) / 10,
          available: Math.round(width * 10) / 10,
        });
      }
    }
    return { inspected, clipped: out };
  }, selector);
  if (inspected < minimum) {
    throw new Error(`Only ${inspected} selects measured below "${selector}" — the select check is vacuous`);
  }
  return clipped;
}
