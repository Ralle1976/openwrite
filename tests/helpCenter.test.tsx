// @vitest-environment happy-dom
/**
 * The help center as its reader meets it in its four tabs. What needs a real
 * browser — contrast, overflow, a film that plays — is measured by
 * `npm run proof:help`. What runs here is what the dialog decides on its own:
 * which tab is open, what a search answers, and that no backtick of the
 * registry reaches a tab.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HelpModal } from '../src/components/HelpModal';
import { HELP_WALKTHROUGHS, WALKTHROUGH_FORMAT } from '../src/core/helpWalkthroughs.mjs';
import { walkthroughDuration } from '../src/core/helpContent.mjs';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../src/i18n/context';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let play: ReturnType<typeof vi.fn>;

const openHelp = async () => {
  await act(() => {
    root.render(
      <I18nProvider>
        <HelpModal
          onClose={vi.fn()}
          onRestartTour={vi.fn()}
          onOpenShortcuts={vi.fn()}
          commands={[]}
        />
      </I18nProvider>,
    );
  });
};

const tab = (id: string) => host.querySelector<HTMLButtonElement>(`#tab-${id}`) as HTMLButtonElement;

const openTab = async (id: string) => {
  await act(() => {
    tab(id).click();
  });
};

const walk = async (key: string) => {
  await act(() => {
    host
      .querySelector('[role="tablist"]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
};

/** A reader types into a field of React: the value through its own setter, then the event. */
const typeInto = (input: HTMLInputElement, value: string) => {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setValue?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

/** The tabs the dialog names as open; there is never more than one. */
const selectedTabs = () =>
  [...host.querySelectorAll('[role="tab"]')]
    .filter((element) => element.getAttribute('aria-selected') === 'true')
    .map((element) => element.id);

const TABS = ['quickStart', 'features', 'shortcuts', 'videos'];

beforeEach(() => {
  // The provider follows the language of the browser: the tests read English.
  localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  // The test DOM has no film to play: what is asked of the element is what counts.
  play = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(HTMLMediaElement.prototype, 'play', { value: play, configurable: true });
});

afterEach(async () => {
  await act(() => root.unmount());
  delete (HTMLMediaElement.prototype as { play?: unknown }).play;
  document.body.replaceChildren();
  localStorage.clear();
});

describe('HelpModal', () => {
  it('opens on the quick start and opens the tab that is chosen', async () => {
    await openHelp();
    expect(selectedTabs()).toEqual(['tab-quickStart']);
    for (const id of ['videos', 'shortcuts', 'features', 'quickStart']) {
      await openTab(id);
      expect(selectedTabs(), id).toEqual([`tab-${id}`]);
      // The panel is the one its tab says it controls.
      expect(host.querySelector('[role="tabpanel"]')?.id, id).toBe(`panel-${id}`);
    }
  });

  it('names its tabs in the language of the page', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'de');
    await openHelp();
    const labels = () => TABS.map((id) => tab(id).textContent?.trim());
    expect(labels()).toEqual(['Schnellstart', 'Funktionen', 'Tastenkürzel', 'Videos']);
  });

  it('lets the arrows walk the tabs and opens the one they land on', async () => {
    await openHelp();
    tab('quickStart').focus();
    await walk('ArrowRight');
    expect(selectedTabs()).toEqual(['tab-features']);
    expect(document.activeElement).toBe(tab('features'));
    // Off the first tab the walk goes round to the last.
    await walk('ArrowLeft');
    await walk('ArrowLeft');
    expect(selectedTabs()).toEqual(['tab-videos']);
    await walk('Home');
    expect(document.activeElement).toBe(tab('quickStart'));
    await walk('End');
    expect(selectedTabs()).toEqual(['tab-videos']);
  });

  it('shows a label of the interface as code, a key as a key, and never a backtick', async () => {
    await openHelp();
    for (const id of TABS) {
      await openTab(id);
      expect(host.textContent ?? '', id).not.toContain('`');
    }
    await openTab('quickStart');
    // A reader meets these on the ribbon; they are spelled there without the backticks.
    const labels = [...host.querySelectorAll('.ow-help-quickstart-steps code')].map(
      (code) => code.textContent,
    );
    expect(labels).toEqual(['New', 'Home', 'Layout', 'Track', 'Export']);
    expect(host.querySelector('.ow-help-offline-box code')?.textContent).toBe('help/videos/');

    await openTab('features');
    expect(host.querySelectorAll('.ow-help-feature-card kbd').length).toBeGreaterThan(0);
  });

  it('answers a search that matches nothing, and clears with its own button', async () => {
    await openHelp();
    await openTab('features');
    const cards = () => host.querySelectorAll('.ow-help-feature-card').length;
    expect(cards()).toBeGreaterThan(0);
    expect(host.querySelector('.ow-help-search-clear')).toBeNull();

    const input = host.querySelector<HTMLInputElement>('.ow-help-search input') as HTMLInputElement;
    await act(() => {
      typeInto(input, 'zz-no-feature-zz');
    });
    expect(host.querySelector('.ow-help-empty')?.textContent).toBe('No feature matches this search.');
    expect(cards()).toBe(0);

    const clear = host.querySelector<HTMLButtonElement>('.ow-help-search-clear') as HTMLButtonElement;
    expect(clear.getAttribute('aria-label')).toBe('Clear search');
    await act(() => {
      clear.click();
    });
    expect(input.value).toBe('');
    expect(host.querySelector('.ow-help-empty')).toBeNull();
    expect(cards()).toBeGreaterThan(0);
    expect(host.querySelector('.ow-help-search-clear')).toBeNull();
  });

  it('offers the offline help before the links that need a network', async () => {
    await openHelp();
    const offline = host.querySelector('.ow-help-offline-box') as HTMLElement;
    const online = host.querySelector('.ow-help-online-box') as HTMLElement;
    expect(offline.compareDocumentPosition(online) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(offline.querySelector('a[download]')?.getAttribute('href')).toBe('./help.html');
  });

  it('lets every walkthrough rest on its poster until the reader starts it', async () => {
    await openHelp();
    await openTab('videos');
    const cards = [...host.querySelectorAll<HTMLElement>('.ow-help-video-card')];
    expect(cards).toHaveLength(HELP_WALKTHROUGHS.length);
    for (const [i, card] of cards.entries()) {
      const id = HELP_WALKTHROUGHS[i].id;
      const video = card.querySelector('video') as HTMLVideoElement;
      expect(video.getAttribute('poster'), id).toBe(`help/videos/${id}.png`);
      expect(video.getAttribute('width'), id).toBe(String(WALKTHROUGH_FORMAT.width));
      // No source and no controls while it rests: the browser answers either with a turning ring over the poster.
      expect(video.hasAttribute('controls'), id).toBe(false);
      expect(video.querySelector('source'), id).toBeNull();
      const start = card.querySelector('button.ow-help-play') as HTMLButtonElement;
      expect(start.getAttribute('aria-label'), id).toBe(`Play the film: ${HELP_WALKTHROUGHS[i].en.title}`);
      // The captions of the page's language are the ones a reader gets first.
      expect(
        [...video.querySelectorAll('track')].map(
          (track) => `${track.getAttribute('srclang')}:${track.hasAttribute('default')}`,
        ),
        id,
      ).toEqual(['de:false', 'en:true']);
      // The film is too small in the dialog to read, and it shows the German app: the line under it says both.
      // Full screen shows the text on a large display alone: a phone leaves the film as small.
      expect(card.querySelector('.ow-help-film-meta')?.textContent, id).toBe(
        `Silent film with captions, ${walkthroughDuration(HELP_WALKTHROUGHS[i])} s · Full screen on a large display makes the text readable · The film shows the German app; its captions are in English`,
      );
    }

    // The button on a poster gives its film the source, the controls of the browser, and plays it from the start.
    const card = cards[0];
    const film = card.querySelector('video') as HTMLMediaElement;
    const start = card.querySelector('button.ow-help-play') as HTMLButtonElement;
    await act(() => {
      start.click();
    });
    expect(film.querySelector('source')?.getAttribute('src')).toBe('help/videos/track-changes.mp4');
    expect(film.hasAttribute('controls')).toBe(true);
    expect(card.querySelector('button.ow-help-play')).toBeNull();
    expect(play).toHaveBeenCalledTimes(1);
    expect(film.currentTime).toBe(0);
    // The button is gone, so the film is where the keyboard goes on.
    expect(document.activeElement).toBe(film);
    expect(cards[1].querySelector('source')).toBeNull();
  });

  it('starts a film at the step of the chapter that is clicked', async () => {
    await openHelp();
    await openTab('videos');
    const card = host.querySelector('.ow-help-video-card') as HTMLElement;
    const film = card.querySelector('video') as HTMLMediaElement;
    const chapters = [...card.querySelectorAll('button.ow-help-chapter')] as HTMLButtonElement[];
    expect(chapters).toHaveLength(HELP_WALKTHROUGHS[0].steps.length);
    // The step in its plain text: a screen reader is told what the row does, glyph or no glyph.
    expect(chapters[2].getAttribute('aria-label')).toBe(
      'Play the film from this chapter: While the recording runs, new text is marked as a change too.',
    );

    // A chapter starts a film that rests on its poster: it gets its source, is asked to play, and seeks once it
    // knows its length.
    await act(() => {
      chapters[2].click();
    });
    expect(card.querySelector('source')?.getAttribute('src')).toBe('help/videos/track-changes.mp4');
    expect(play).toHaveBeenCalledTimes(1);
    expect(film.currentTime).toBe(0);
    await act(() => {
      film.dispatchEvent(new Event('loadedmetadata'));
    });
    expect(film.currentTime).toBe(
      WALKTHROUGH_FORMAT.titleSeconds + 2 * WALKTHROUGH_FORMAT.stepSeconds,
    );

    // A film that is loaded seeks at once.
    Object.defineProperty(film, 'readyState', { value: 1 });
    await act(() => {
      chapters[0].click();
    });
    expect(film.currentTime).toBe(WALKTHROUGH_FORMAT.titleSeconds);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('leaves one caption on a film after a seek: the one of the time the film is at', async () => {
    await openHelp();
    await openTab('videos');
    const film = host.querySelector('video') as HTMLMediaElement;
    // What the browser was asked of its tracks. Chromium keeps the caption a seek sets out from on the film, beside
    // the one it lands in; a track that leaves the film and comes back is drawn anew.
    const asked: string[] = [];
    const showing = {
      get mode() {
        return 'showing';
      },
      set mode(value: string) {
        asked.push(value);
      },
    };
    const off = { mode: 'disabled' };
    Object.defineProperty(film, 'textTracks', { value: [showing, off], configurable: true });

    await act(() => {
      film.dispatchEvent(new Event('seeked'));
    });
    expect(asked).toEqual(['hidden', 'showing']);
    // A track the reader turned off is left alone.
    expect(off.mode).toBe('disabled');
  });

  it('opens the German captions first on a German page', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'de');
    await openHelp();
    await openTab('videos');
    const defaults = [...host.querySelectorAll('.ow-help-video-card video')].map(
      (video) =>
        [...video.querySelectorAll('track')]
          .find((track) => track.hasAttribute('default'))
          ?.getAttribute('srclang'),
    );
    expect(defaults).toEqual(HELP_WALKTHROUGHS.map(() => 'de'));
    // A German page needs no note that the film shows the German app.
    expect(host.querySelector('.ow-help-film-meta')?.textContent).toBe(
      `Stummer Film mit Untertiteln, ${walkthroughDuration(HELP_WALKTHROUGHS[0])} s · Im Vollbild auf einem großen Bildschirm ist der Text lesbar`,
    );
  });
});
