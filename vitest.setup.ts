import { beforeAll, afterAll, beforeEach } from 'vitest';
import { Window } from 'happy-dom';

const window = new Window();

// Make happy-dom window available as global
globalThis.window = window;
globalThis.document = window.document;
globalThis.localStorage = window.localStorage;
globalThis.sessionStorage = window.sessionStorage;
globalThis.HTMLElement = window.HTMLElement;
globalThis.HTMLInputElement = window.HTMLInputElement;
globalThis.HTMLButtonElement = window.HTMLButtonElement;
globalThis.HTMLMediaElement = window.HTMLMediaElement;
globalThis.HTMLVideoElement = window.HTMLVideoElement;
globalThis.Event = window.Event;
globalThis.KeyboardEvent = window.KeyboardEvent;
globalThis.MouseEvent = window.MouseEvent;
globalThis.PointerEvent = window.PointerEvent;

beforeAll(() => {
  console.log('[SETUP] happy-dom globals initialized');
});

beforeEach(() => {
  console.log('[SETUP] beforeEach - clearing localStorage');
  window.localStorage.clear();
  window.sessionStorage.clear();
  console.log('[SETUP] beforeEach - localStorage cleared, getItem:', window.localStorage.getItem('openwrite:locale'));
});

afterAll(() => {
  console.log('[SETUP] cleanup');
});
