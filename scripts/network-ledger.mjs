/**
 * scripts/network-ledger.mjs — what leaves a browser context.
 *
 * A proof that claims "nothing leaves the machine" keeps two ledgers: the
 * requests of the context on the wire, and the calls out of a frame as they
 * start. The second counts an attempt even where the policy of the app stops
 * it, and it is the ledger that sees a WebSocket: the `websocket` event of the
 * browser library reported no socket in these runs (Playwright 1.65, Chromium
 * 159), neither for a refused nor for an accepted handshake.
 */

/** Watch a context from its first navigation: every request, and every call out of a frame. */
export async function watchNetwork(context) {
  const requests = [];
  context.on('request', (request) => requests.push({ url: request.url(), type: request.resourceType() }));

  const calls = [];
  await context.exposeBinding('__owCallOut', (_source, call) => {
    calls.push(call);
  });
  await context.addInitScript(() => {
    const report = (kind, url) => Promise.resolve(window.__owCallOut?.(`${kind} ${url}`)).catch(() => {});
    const counting = (Native, kind) =>
      new Proxy(Native, {
        construct(Target, args) {
          report(kind, String(args[0]));
          return new Target(...args);
        },
      });
    const nativeFetch = window.fetch;
    window.fetch = (...args) => {
      report('fetch', String(args[0] instanceof Request ? args[0].url : args[0]));
      return nativeFetch.apply(window, args);
    };
    const nativeOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      report('xhr', String(url));
      return nativeOpen.call(this, method, url, ...rest);
    };
    window.WebSocket = counting(window.WebSocket, 'websocket');
    window.EventSource = counting(window.EventSource, 'eventsource');
    const nativeBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => {
      report('beacon', String(url));
      return nativeBeacon(url, data);
    };
  });
  return { requests, calls };
}

/** What left the machine: a call out of the page, a request beyond the app's own files. */
export function networkLeaks(network, origin) {
  const foreign = network.requests.filter(
    (request) => /^https?:/.test(request.url) && new URL(request.url).origin !== origin,
  );
  const calling = network.requests.filter((request) => ['fetch', 'xhr', 'eventsource', 'websocket'].includes(request.type));
  return [
    ...network.calls.map((call) => `the page called out: ${call}`),
    ...foreign.map((request) => `a request left the app's own origin: ${request.url}`),
    ...calling.map((request) => `a script of the page called out: ${request.type} ${request.url}`),
  ];
}
