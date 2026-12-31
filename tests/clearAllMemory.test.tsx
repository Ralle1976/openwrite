// @vitest-environment happy-dom
/**
 * Clear All as the shell wires it: the session resets, and the library, the
 * proofing and the mail merge that stand beside it in memory go with it —
 * without a write, without a status of their own, and without coming back
 * when the keeping is switched on again. The session itself is a stand-in
 * that does what its hook does to the switch; the browser flow is measured
 * by `npm run proof:privacy`.
 */
import { act, useMemo, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLibraryEntry, LIBRARY_STORE_KEY } from '../src/core/documentLibrary';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { KEEP_SETTING_KEY, setKeepingOn } from '../src/core/keepSetting';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { PROOFING_KEY } from '../src/core/sessionKeys';
import { discardStoredSession } from '../src/core/sessionDiscard';
import type { DocumentIO } from '../src/hooks/useDocumentIO';
import { useDocumentLibrary, type UseDocumentLibrary } from '../src/hooks/useDocumentLibrary';
import type { DocumentPresentation } from '../src/hooks/useDocumentPresentation';
import type { DocumentSession } from '../src/hooks/useDocumentSession';
import { useMailMerge, type MailMerge } from '../src/hooks/useMailMerge';
import { useProofing, type ProofingController } from '../src/hooks/useProofing';
import { useShellViewModel, type ShellViewModel } from '../src/hooks/useShellViewModel';
import { useWorkbenchState } from '../src/hooks/useWorkbenchState';
import { I18nProvider } from '../src/i18n/context';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLEARED_STATUS = 'Everything deleted';
const noop = () => {};

interface Harness {
  shell: ShellViewModel;
  library: UseDocumentLibrary;
  proofing: ProofingController;
  merge: MailMerge;
  status: string;
  importNotice: DocumentIO['importNotice'];
  setKeeping: (on: boolean) => void;
}

function Harness({ onReady }: { onReady: (harness: Harness) => void }) {
  const [status, setStatus] = useState('');
  const [keeping, setKeeping] = useState(true);
  const [importNotice, setImportNotice] = useState<DocumentIO['importNotice']>({
    fileName: 'letter.docx',
    losses: ['Two images were not imported'],
  });
  const workbenchState = useWorkbenchState();
  const docSnapshot = DEFAULT_DOCUMENT_CONTENT;

  const proofing = useProofing({
    editor: null,
    docSnapshot,
    sessionReady: true,
    keeping,
    setStatusMessage: setStatus,
  });
  const library = useDocumentLibrary({
    editor: null,
    docSnapshot,
    title: 'Kept letter',
    comments: [],
    sources: [],
    pageSetup: DEFAULT_PAGE_SETUP,
    wordCount: 3,
    keeping,
    setTitle: noop,
    setComments: noop,
    setSources: noop,
    setPageSetup: noop,
    setDocSnapshot: noop,
    setPendingDraft: noop,
    setActiveCommentId: noop,
    setActiveModal: noop,
    setStatusMessage: setStatus,
  });
  const merge = useMailMerge({
    title: 'Kept letter',
    comments: [],
    pageSetup: DEFAULT_PAGE_SETUP,
    author: 'Ada',
    docSnapshot,
    insertAtCaret: noop,
    setStatusMessage: setStatus,
  });

  // The parts of the session and the presentation the shell reads while it
  // builds its view model; the click of Clear All does what the hook does.
  const session = useMemo(
    () => ({
      mode: 'write',
      setMode: noop,
      statusMessage: status,
      editor: null,
      unreadable: null,
      setUnreadable: noop,
      title: 'Kept letter',
      comments: [],
      pageSetup: DEFAULT_PAGE_SETUP,
      activeModal: null,
      setActiveModal: noop,
      docSnapshot,
      author: 'Ada',
      setPageSetup: noop,
      restartTour: noop,
      openTemplates: noop,
      clearEverything: () => {
        setKeepingOn(false);
        setKeeping(false);
        void discardStoredSession(true);
        setStatus(CLEARED_STATUS);
      },
    }),
    [status],
  );
  const presentation = { metrics: {}, liveTotalPages: 1 } as unknown as DocumentPresentation;
  const io = {
    importNotice,
    dismissImportNotice: () => setImportNotice(null),
    handleApplyTemplate: noop,
  } as unknown as DocumentIO;

  const shell = useShellViewModel({
    session: session as unknown as DocumentSession,
    workbenchState,
    presentation,
    proofing,
    suiteCommands: [],
    merge,
    library,
    io,
  });
  onReady({ shell, library, proofing, merge, status, importNotice, setKeeping });
  return null;
}

let host: HTMLDivElement;
let root: Root;
let harness: Harness | null = null;

const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

/** The harness of the latest render: the hooks hand out new values with every state change. */
const view = new Proxy({} as Harness, {
  get: (_target, key: string) => (harness as unknown as Record<string, unknown>)[key],
});

async function mount(): Promise<Harness> {
  // The act stays open until the stored state has been read, so its state
  // updates land inside it.
  await act(async () => {
    root.render(
      <I18nProvider>
        <Harness
          onReady={(current) => {
            harness = current;
          }}
        />
      </I18nProvider>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  if (!harness) throw new Error('The harness did not report back');
  return view;
}

beforeEach(() => {
  localStorage.clear();
  setKeepingOn(true);
  localStorage.setItem(
    PROOFING_KEY,
    JSON.stringify({ setting: 'en', ignored: ['qqqq'], dictionary: ['zzzjargon'] }),
  );
  localStorage.setItem(
    LIBRARY_STORE_KEY,
    JSON.stringify([
      createLibraryEntry({
        title: 'Kept letter',
        doc: DEFAULT_DOCUMENT_CONTENT,
        comments: [],
        pageSetup: DEFAULT_PAGE_SETUP,
        sources: [],
        wordCount: 3,
      }),
    ]),
  );
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  harness = null;
});

describe('Clear All reaches what stands beside the session (#83)', () => {
  it('loads the kept state first — the test starts from a browser that keeps', async () => {
    const current = await mount();
    expect(current.library.entries).toHaveLength(1);
    expect(current.proofing.state.setting).toBe('en');
    expect(current.proofing.state.ignored).toEqual(['qqqq']);
    expect(current.proofing.state.dictionary).toEqual(['zzzjargon']);
  });

  it('clears the library, the proofing and the mail merge in memory, without a write or a status of their own', async () => {
    const current = await mount();
    const writes = vi.spyOn(localStorage, 'setItem');
    act(() => {
      current.merge.loadSourceText('name,city\nAda,London\n', 'csv', true);
      current.proofing.openPanel();
    });
    expect(current.merge.source).not.toBeNull();
    expect(current.proofing.open).toBe(true);

    await act(async () => {
      current.shell.modals.onConfirmClearAll();
      await flush();
    });

    expect(current.library.entries).toEqual([]);
    expect(current.library.activeEntryId).toBeNull();
    expect(current.proofing.state).toEqual({ setting: 'auto', ignored: [], dictionary: [] });
    expect(current.proofing.open).toBe(false);
    expect(current.merge.source).toBeNull();
    expect(current.importNotice).toBeNull();
    expect(current.status).toBe(CLEARED_STATUS);
    expect(localStorage.getItem(KEEP_SETTING_KEY)).toBeNull();
    expect(localStorage.getItem(PROOFING_KEY)).toBeNull();
    expect(localStorage.getItem(LIBRARY_STORE_KEY)).toBeNull();
    const writtenKeys = writes.mock.calls.map(([key]) => key);
    expect(writtenKeys).not.toContain(PROOFING_KEY);
    expect(writtenKeys).not.toContain(LIBRARY_STORE_KEY);
  });

  it('writes nothing of the cleared state back when the keeping is switched on again', async () => {
    const current = await mount();
    await act(async () => {
      current.shell.modals.onConfirmClearAll();
      await flush();
    });

    await act(async () => {
      setKeepingOn(true);
      current.setKeeping(true);
      await flush();
    });

    // The proofing effect runs with the switch and stores the state of the
    // moment — which is the empty one.
    expect(JSON.parse(localStorage.getItem(PROOFING_KEY) ?? 'null')).toEqual({
      setting: 'auto',
      ignored: [],
      dictionary: [],
    });
    expect(JSON.parse(localStorage.getItem(LIBRARY_STORE_KEY) ?? '[]')).toEqual([]);
    expect(current.library.entries).toEqual([]);
    expect(current.proofing.state.dictionary).toEqual([]);
  });
});
