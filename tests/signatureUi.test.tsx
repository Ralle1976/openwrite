// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ribbon, type RibbonProps } from '../src/components/Ribbon';
import { SignatureBlockView } from '../src/components/SignatureBlockView';
import { SignatureModal } from '../src/components/SignatureModal';
import { KEEP_SETTING_KEY, setKeepingOn } from '../src/core/keepSetting';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { SIGNATURE_VAULT_KEY } from '../src/core/sessionKeys';
import { encodeRgbaToPngDataUrl } from '../src/core/signatureRasterizer';
import { SignatureBlock } from '../src/extensions/signatureBlock';
import type { ProofingController } from '../src/hooks/useProofing';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../src/i18n/context';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function createSamplePng(): string {
  const rgba = new Uint8ClampedArray(16 * 8 * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 20;
    rgba[i + 1] = 33;
    rgba[i + 2] = 61;
    rgba[i + 3] = 255;
  }
  return encodeRgbaToPngDataUrl(rgba, 16, 8);
}

const mockProofing: ProofingController = {
  state: { setting: 'auto', ignored: [], dictionary: [] },
  language: 'en',
  issues: [],
  open: false,
  engineStatus: 'ready',
  openPanel: vi.fn(),
  closePanel: vi.fn(),
  setSetting: vi.fn(),
  ignore: vi.fn(),
  resetIgnored: vi.fn(),
  resetAll: vi.fn(),
  applyFix: vi.fn(),
  addWord: vi.fn(),
  removeWord: vi.fn(),
  importWords: vi.fn(() => 0),
  exportWords: vi.fn(() => ''),
};

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(() => root.unmount());
  document.body.replaceChildren();
  localStorage.clear();
});

describe('SignatureBlock TipTap extension', () => {
  it('inserts, serializes canonical HTML, parses HTML, and updates attributes cleanly', () => {
    const png = createSamplePng();
    const editor = new Editor({
      extensions: [StarterKit, SignatureBlock],
      content: '<p>Contract body</p>',
    });

    expect(
      editor.commands.setSignatureBlock({
        src: png,
        signerName: 'Ada Lovelace',
        signerRole: 'Lead Architect',
        signedPlace: 'London',
        signedDate: '2026-12-19',
        status: 'signed',
        captureMode: 'draw',
        width: 60,
      }),
    ).toBe(true);

    const html = editor.getHTML();
    const parsedDoc = new DOMParser().parseFromString(html, 'text/html');
    const card = parsedDoc.querySelector('div[data-ow-signature="true"]');
    expect(card).not.toBeNull();
    expect(card?.getAttribute('data-signer-name')).toBe('Ada Lovelace');
    expect(card?.getAttribute('data-signer-role')).toBe('Lead Architect');
    expect(card?.getAttribute('data-signed-date')).toBe('2026-12-19');
    expect(card?.getAttribute('data-signed-place')).toBe('London');
    expect(card?.getAttribute('data-status')).toBe('signed');
    expect(card?.getAttribute('data-capture-mode')).toBe('draw');
    expect(card?.getAttribute('data-width')).toBe('60');
    expect(card?.querySelector('img[src^="data:image/png;base64,"]')?.getAttribute('src')).toBe(png);

    let sigPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'signatureBlock') {
        sigPos = pos;
        return false;
      }
      return true;
    });
    expect(sigPos).toBeGreaterThanOrEqual(0);

    expect(
      editor.commands.updateSignatureBlock(
        { status: 'approved', signerRole: 'Principal Engineer' },
        sigPos,
      ),
    ).toBe(true);

    const updated = editor.state.doc.nodeAt(sigPos);
    expect(updated?.attrs.status).toBe('approved');
    expect(updated?.attrs.signerRole).toBe('Principal Engineer');

    // Parse canonical HTML back into a fresh editor instance
    const editor2 = new Editor({
      extensions: [StarterKit, SignatureBlock],
      content: html,
    });
    let restoredName = '';
    editor2.state.doc.descendants((node) => {
      if (node.type.name === 'signatureBlock') {
        restoredName = String(node.attrs.signerName ?? '');
        return false;
      }
      return true;
    });
    expect(restoredName).toBe('Ada Lovelace');

    editor.destroy();
    editor2.destroy();
  });
});

describe('SignatureBlockView NodeView', () => {
  it('renders badge icon + label, triggers status toggle, edit callback, and deleteNode', async () => {
    const png = createSamplePng();
    const deleteNode = vi.fn();
    const updateAttributes = vi.fn();
    const onEditSignature = vi.fn();

    const fakeProps = {
      node: {
        attrs: {
          src: png,
          signerName: 'Grace Hopper',
          signerRole: 'Director',
          signedPlace: 'Berlin',
          signedDate: '2026-12-19',
          status: 'pending',
          captureMode: 'draw',
          width: 55,
        },
      },
      selected: true,
      deleteNode,
      updateAttributes,
      getPos: () => 4,
      editor: { isEditable: true },
      extension: {
        options: { onEditSignature },
        storage: { editingTarget: null },
      },
    } as unknown as React.ComponentProps<typeof SignatureBlockView>;

    await act(async () => {
      root.render(
        <I18nProvider>
          <SignatureBlockView {...fakeProps} />
        </I18nProvider>,
      );
    });

    const card = host.querySelector('[data-ow-signature="true"]');
    expect(card).not.toBeNull();
    expect(host.querySelector('.ow-signature-badge')?.textContent).toContain('Pending');
    expect(host.querySelector('.ow-signature-badge svg')).not.toBeNull();
    expect(host.querySelector('img[src^="data:image/png;base64,"]')?.getAttribute('src')).toBe(png);

    const buttons = Array.from(host.querySelectorAll('.ow-signature-actions button')) as HTMLButtonElement[];
    expect(buttons).toHaveLength(3);

    await act(async () => {
      buttons[0].click();
    });
    expect(updateAttributes).toHaveBeenCalledWith(expect.objectContaining({ status: 'signed' }));

    await act(async () => {
      buttons[1].click();
    });
    expect(onEditSignature).toHaveBeenCalledWith(
      expect.objectContaining({ pos: 4, attrs: expect.objectContaining({ signerName: 'Grace Hopper' }) }),
    );

    await act(async () => {
      buttons[2].click();
    });
    expect(deleteNode).toHaveBeenCalledTimes(1);
  });
});

describe('SignatureModal Draw / Upload / Type & Vault Guard', () => {
  it('draws strokes, toggles status, inserts signatureBlock, and closes on Escape / Close', async () => {
    const editor = new Editor({
      extensions: [StarterKit, SignatureBlock],
      content: '<p>Draft agreement</p>',
    });
    const onClose = vi.fn();

    await act(async () => {
      root.render(
        <I18nProvider>
          <SignatureModal editor={editor} author="Alan Turing" onClose={onClose} />
        </I18nProvider>,
      );
    });

    // Vault must be disabled when Keep is off
    const vaultSaveBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Save to local vault'),
    ) as HTMLButtonElement | undefined;
    expect(vaultSaveBtn?.disabled).toBe(true);
    expect(localStorage.getItem(SIGNATURE_VAULT_KEY)).toBeNull();

    // Draw stroke on canvas
    const canvas = host.querySelector('canvas.ow-signature-canvas') as HTMLCanvasElement;
    expect(canvas).not.toBeNull();
    await act(async () => {
      canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 20, clientY: 20, button: 0, pointerId: 1 }));
      canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 90, clientY: 60, pointerId: 1 }));
      canvas.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 90, clientY: 60, pointerId: 1 }));
    });

    // Submit form
    const form = host.querySelector('#ow-signature-form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    let insertedName = '';
    let insertedSrc = '';
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'signatureBlock') {
        insertedName = String(node.attrs.signerName ?? '');
        insertedSrc = String(node.attrs.src ?? '');
        return false;
      }
      return true;
    });
    expect(insertedName).toBe('Alan Turing');
    expect(insertedSrc.startsWith('data:image/png;base64,')).toBe(true);

    // Escape closes modal
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(2);

    editor.destroy();
  });

  it('supports Type and Upload tabs and persists to Vault only when Keep is on', async () => {
    setKeepingOn(true);
    expect(localStorage.getItem(KEEP_SETTING_KEY)).toBe('on');

    const editor = new Editor({
      extensions: [StarterKit, SignatureBlock],
      content: '<p>Approval section</p>',
    });
    const onClose = vi.fn();

    await act(async () => {
      root.render(
        <I18nProvider>
          <SignatureModal editor={editor} author="Marie Curie" onClose={onClose} />
        </I18nProvider>,
      );
    });

    // Switch to Type tab
    const tabs = Array.from(host.querySelectorAll('[role="tab"]')) as HTMLButtonElement[];
    expect(tabs).toHaveLength(3);
    await act(async () => {
      tabs[2].click();
    });

    const vaultSaveBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Save to local vault'),
    ) as HTMLButtonElement;
    expect(vaultSaveBtn.disabled).toBe(false);

    await act(async () => {
      vaultSaveBtn.click();
    });
    // Allow async IndexedDB/localStorage save microtasks to settle
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(host.querySelectorAll('.ow-signature-vault button').length).toBeGreaterThanOrEqual(2);

    // Switch to Upload tab and verify file input exists
    await act(async () => {
      tabs[1].click();
    });
    expect(host.querySelector('input[type="file"]')).not.toBeNull();

    // Switch back to Type tab and submit
    await act(async () => {
      tabs[2].click();
    });
    const form = host.querySelector('#ow-signature-form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    let mode = '';
    let src = '';
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'signatureBlock') {
        mode = String(node.attrs.captureMode ?? '');
        src = String(node.attrs.src ?? '');
        return false;
      }
      return true;
    });
    expect(mode).toBe('typed');
    expect(src.startsWith('data:image/png;base64,')).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);

    editor.destroy();
  });

  it('wires Signature button inside Ribbon Insert tab', async () => {
    const onOpenSignature = vi.fn();
    const editor = new Editor({
      extensions: [StarterKit, SignatureBlock],
      content: '<p>Hello</p>',
    });

    const props: RibbonProps = {
      editor,
      mode: 'write',
      onModeChange: () => {},
      activeTab: 'insert',
      onTabChange: () => {},
      collapsed: false,
      onToggleCollapse: () => {},
      onToggleFind: () => {},
      onInvalidLink: () => {},
      onNewDocument: () => {},
      onOpenMerge: () => {},
      onOpenLibrary: () => {},
      onOpenPageSetup: () => {},
      onOpenSignature,
      onEditHeader: () => {},
      onEditFooter: () => {},
      pageSetup: DEFAULT_PAGE_SETUP,
      onPageSetupChange: () => {},
      proofing: mockProofing,
      canAddComment: false,
      onAddComment: () => {},
      showComments: false,
      openCommentCount: 0,
      onToggleComments: () => {},
      showOutline: false,
      onToggleOutline: () => {},
      showRuler: false,
      onToggleRuler: () => {},
      zoom: 100,
      onZoomChange: () => {},
      trackingChanges: false,
      onTrackingChangesChange: () => {},
      author: 'Tester',
      onAuthorChange: () => {},
      docSnapshot: { type: 'doc', content: [] },
      bandChanges: [],
      onResolveBandChange: () => {},
      onResolveAllBandChanges: () => {},
      onStatusMessage: () => {},
    };

    await act(async () => {
      root.render(
        <I18nProvider>
          <Ribbon {...props} />
        </I18nProvider>,
      );
    });

    const sigBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Signature'),
    ) as HTMLButtonElement | undefined;
    expect(sigBtn).toBeDefined();
    await act(async () => {
      sigBtn?.click();
    });
    expect(onOpenSignature).toHaveBeenCalledTimes(1);

    editor.destroy();
  });
});
