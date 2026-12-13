// OrcaSlicer's page bridge (window.orca) for a plugin page opened in a browser: OrcaSlicer's Device tab, which with
// printer agents off shows the printer preset's host URL. The plugin's own local server serves the page and carries
// its messages (python/pagehost.py): POST /orca/message for each of the page's, a long POST /orca/poll for the
// plugin's. OrcaSlicer's Device tab adds the preset's API key to every fetch() (PrinterWebView::SendAPIKey); this
// file never sees it. Inside OrcaSlicer's own plugin tab window.orca already exists and nothing here runs.

export type BrowserHostState = 'connecting' | 'connected' | 'refused' | 'offline';
type Handler = (message: any) => void;

interface HostWindow {
  orca?: { postMessage(message: unknown): void; onMessage(handler: Handler): void };
  location: { protocol: string };
  fetch: typeof fetch;
  crypto: { getRandomValues<T extends ArrayBufferView>(array: T): T };
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (id: any) => void;
}

export interface BrowserHostOptions {
  /** The error of a reply the page waits for when its message could not be sent (in the page's language). */
  offlineText?: () => string;
  /** ms a message may take before it counts as lost (default 20 s): one stuck request never holds back the rest. */
  messageTimeoutMs?: number;
  /** ms a poll may take (default 35 s, a little over the plugin's 25 s wait) before the channel counts as offline. */
  pollTimeoutMs?: number;
}

const MESSAGE = '/orca/message', POLL = '/orca/poll';
const RETRY_MS = [1000, 2000, 5000, 10000];
const MESSAGE_TIMEOUT_MS = 20000, POLL_TIMEOUT_MS = 35000;
let installed = false;
let state: BrowserHostState = 'connecting';
const stateListeners = new Set<(s: BrowserHostState) => void>();

/** Whether the page runs in a browser through installBrowserHost (OrcaSlicer's Device tab), not in a plugin tab. */
export function inBrowserHost(): boolean { return installed; }
export function browserHostState(): BrowserHostState { return state; }
/** Called on every change of the channel's state; returns the unsubscribe. */
export function onBrowserHostState(fn: (s: BrowserHostState) => void): () => void {
  stateListeners.add(fn);
  return () => { stateListeners.delete(fn); };
}

function setState(next: BrowserHostState): void {
  if (next === state) return;
  state = next;
  stateListeners.forEach(fn => { try { fn(next); } catch { /* a listener's own problem */ } });
}

function newSession(win: HostWindow): string {
  return Array.from(win.crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}

/** Stand in for window.orca when the page was loaded over http(s) without it. True when installed (now or before). */
export function installBrowserHost(options: BrowserHostOptions = {}, win: HostWindow = window as unknown as HostWindow): boolean {
  if (installed) return true;
  if (win.orca || !/^https?:$/.test(win.location.protocol)) return false;
  installed = true;
  const session = newSession(win);
  const handlers: Handler[] = [];
  const dispatch = (m: unknown) => handlers.forEach(h => { try { h(m); } catch { /* the page reports its own errors */ } });
  // Every request has a deadline (AbortController with a timer: AbortSignal.timeout is newer than the Safari 14 target).
  const call = (path: string, body: unknown, ms: number) => {
    const abort = typeof AbortController === 'function' ? new AbortController() : undefined;
    let timer: unknown;
    const late = new Promise<never>((_, reject) => {
      timer = win.setTimeout(() => { abort?.abort(); reject(new Error('timeout')); }, ms);
    });
    const sent = win.fetch(path, {
      method: 'POST', cache: 'no-store', credentials: 'same-origin', signal: abort?.signal,
      headers: { 'Content-Type': 'application/json', 'X-Orca-Session': session }, body: JSON.stringify(body ?? null),
    });
    return Promise.race([sent, late]).finally(() => win.clearTimeout?.(timer));
  };
  const messageMs = options.messageTimeoutMs ?? MESSAGE_TIMEOUT_MS, pollMs = options.pollTimeoutMs ?? POLL_TIMEOUT_MS;
  // 429 is the plugin's one-minute lockout after wrong keys: the poll waits and tries again (with the right key it is
  // never counted). 401/403: no key, or a wrong one.
  const refusedStatus = (status: number) => status === 401 || status === 403;
  // A message that never reached the plugin still gets its reply, so the page doesn't wait on it forever.
  // It never throws: a throw here would reject the send queue below and no later message would be sent.
  const lost = (m: any) => {
    if (!m || typeof m !== 'object' || m.id === undefined || m.id === null) return;
    let error = 'offline';
    try { error = options.offlineText?.() ?? error; } catch { /* the page's own problem; the reply still comes */ }
    dispatch({ type: 'reply', id: m.id, error });
  };
  let sending: Promise<void> = Promise.resolve();
  win.orca = {
    postMessage(m: unknown) {
      sending = sending.then(async () => {
        try {
          const r = await call(MESSAGE, m, messageMs);
          if (refusedStatus(r.status) || r.status === 429) { setState(r.status === 429 ? 'offline' : 'refused'); lost(m); }
          else if (!r.ok) lost(m);
        } catch { setState('offline'); lost(m); }
      });
    },
    onMessage(h: Handler) { if (typeof h === 'function') handlers.push(h); },
  };
  const sleep = (ms: number) => new Promise<void>(resolve => { win.setTimeout(resolve, ms); });
  void (async () => {
    let failures = 0;
    // The seq of the last batch received: the plugin sends a batch again until a poll acknowledges it, so an answer
    // lost on the way (Wi-Fi drop, a poll past its deadline) loses no message.
    let ack = 0;
    for (;;) {
      if (failures) await sleep(RETRY_MS[Math.min(failures, RETRY_MS.length) - 1]);
      try {
        const r = await call(POLL, { ack }, pollMs);
        // Refused: no key (a browser outside OrcaSlicer, or OrcaSlicer's first load before it adds the key) or a wrong
        // one. Polling on would count wrong keys against the plugin's lockout: stop. Anything else not ok (429 while
        // locked, 503 while every poll slot is taken or the plugin is closing, a poll past its deadline) is tried again later.
        if (refusedStatus(r.status)) { setState('refused'); return; }
        if (!r.ok) throw new Error(String(r.status));
        const data = await r.json();
        if (Number.isInteger(data?.seq)) ack = data.seq;
        failures = 0;
        setState('connected');
        for (const m of Array.isArray(data?.messages) ? data.messages : []) dispatch(m);
      } catch {
        failures++;
        setState('offline');
      }
    }
  })();
  return true;
}
