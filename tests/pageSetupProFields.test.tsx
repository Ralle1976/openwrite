// @vitest-environment happy-dom
/**
 * The watermark and the page border of Page Layout Pro open their fields only
 * once they are switched on and keep them open while a value is typed. Their
 * validators refuse an empty text and a cleared width, so a handler that hands
 * the validator's result to the document closes the fields on the very
 * keystroke that empties one — and never opens them for the watermark, which
 * starts out without a text.
 */
import React, { useState } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PageSetupPageBorder } from '../src/components/PageSetupPageBorder';
import { PageSetupWatermark } from '../src/components/PageSetupWatermark';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { I18nProvider } from '../src/i18n/context';
import type { PageSetup } from '../src/types/document';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type View = (pageSetup: PageSetup, onChange: (next: PageSetup) => void) => React.ReactNode;

let host: HTMLDivElement;
let root: Root;
/** Every page setup the field handed to the document, in order. */
let handedOver: PageSetup[];

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  handedOver = [];
});

afterEach(async () => {
  await act(() => root.unmount());
  document.body.replaceChildren();
});

function Harness({ children }: { children: View }) {
  const [pageSetup, setPageSetup] = useState<PageSetup>(DEFAULT_PAGE_SETUP);
  return (
    <>
      {children(pageSetup, (next) => {
        handedOver.push(next);
        setPageSetup(next);
      })}
    </>
  );
}

const mount = (view: View) =>
  act(() =>
    root.render(
      <I18nProvider>
        <Harness>{view}</Harness>
      </I18nProvider>,
    ),
  );

const last = () => handedOver[handedOver.length - 1];

const click = (element: Element | null | undefined) =>
  act(() => {
    (element as HTMLElement | null | undefined)?.click();
  });

/** Type into a controlled input the way a keystroke does. */
const type = (input: Element | null | undefined, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });

describe('PageSetupWatermark', () => {
  const mountWatermark = () =>
    mount((pageSetup, onChange) => (
      <PageSetupWatermark pageSetup={pageSetup} onChange={onChange} />
    ));
  const toggleWatermark = (): HTMLInputElement =>
    host.querySelector('.ow-setup-group input[type="checkbox"]') as HTMLInputElement;
  const textInput = (): HTMLInputElement =>
    host.querySelector('.ow-watermark-field input[type="text"]') as HTMLInputElement;

  it('opens the fields of the watermark when it is switched on, before it has a text', () => {
    mountWatermark();
    expect(host.querySelector('.ow-watermark-grid')).toBeNull();

    click(toggleWatermark());

    expect(host.querySelector('.ow-watermark-grid')).not.toBeNull();
    expect(toggleWatermark().checked).toBe(true);
    expect(textInput().value).toBe('');
    expect(last().watermark).toEqual({ text: '', angle: 45, opacity: 0.15, color: '#999999' });
  });

  it('stores a typed text validated', () => {
    mountWatermark();
    click(toggleWatermark());

    type(textInput(), '  DRAFT  ');

    expect(last().watermark).toEqual({ text: 'DRAFT', angle: 45, opacity: 0.15, color: '#999999' });
    expect(textInput().value).toBe('DRAFT');
  });

  it('keeps the fields open while the text is empty', () => {
    mountWatermark();
    click(toggleWatermark());
    type(textInput(), 'DRAFT');

    type(textInput(), '');

    expect(host.querySelector('.ow-watermark-grid')).not.toBeNull();
    expect(toggleWatermark().checked).toBe(true);
    expect(last().watermark).toEqual({ text: '', angle: 45, opacity: 0.15, color: '#999999' });
  });

  it('drops the watermark when it is switched off', () => {
    mountWatermark();
    click(toggleWatermark());
    type(textInput(), 'DRAFT');

    click(toggleWatermark());

    expect(host.querySelector('.ow-watermark-grid')).toBeNull();
    expect(last().watermark).toBeUndefined();
  });
});

describe('PageSetupPageBorder', () => {
  const mountBorder = () =>
    mount((pageSetup, onChange) => (
      <PageSetupPageBorder pageSetup={pageSetup} onChange={onChange} />
    ));
  const toggleBorder = (): HTMLInputElement =>
    host.querySelector('.ow-setup-group input[type="checkbox"]') as HTMLInputElement;
  const widthInput = (): HTMLInputElement =>
    host.querySelector('.ow-border-field input[type="number"]') as HTMLInputElement;

  it('opens the fields of the border with its defaults when it is switched on', () => {
    mountBorder();

    click(toggleBorder());

    expect(host.querySelector('.ow-border-grid')).not.toBeNull();
    expect(last().pageBorder).toEqual({ style: 'solid', widthPt: 0.75, color: '#000000' });
  });

  it('keeps the fields open while the width is cleared, and rounds a typed width', () => {
    mountBorder();
    click(toggleBorder());

    type(widthInput(), '');

    expect(host.querySelector('.ow-border-grid')).not.toBeNull();
    expect(toggleBorder().checked).toBe(true);
    expect(last().pageBorder).toEqual({ style: 'solid', widthPt: 0, color: '#000000' });

    type(widthInput(), '1.3');

    expect(last().pageBorder).toEqual({ style: 'solid', widthPt: 1.25, color: '#000000' });
  });
});
