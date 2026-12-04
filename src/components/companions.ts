/*
 * The rules of OuiCompanions, with no DOM and no Vue so scripts/companions.test.mjs can run them. A row is one entry of
 * python/mesh.py's Mesh.companions(), as the plugin's Python sends it to the page.
 */
import type { OuiState } from './OuiStatus.vue';

/** `absent`: not loaded in this OrcaSlicer. Whether it is installed can't be known (OrcaSlicer denies plugins its install records). */
export type OuiCompanionState = 'running' | 'stale' | 'other_process' | 'update' | 'newer' | 'absent';
export interface OuiCompanionRow {
  id: string; name: string; state: OuiCompanionState | string;
  /** One line about it, in the page's language (the plugin words mesh's state text). */ text?: string;
  version?: string; /** Its Orca Cloud listing, for "Get". */ url?: string;
  /** How it opens: its own window (mesh mailbox), its local page (`page_url`), or only its tab (named, not switched to). */
  open?: 'window' | 'url' | 'tab' | null; page_url?: string;
}

export const COMPANION_TONE: Record<OuiCompanionState, OuiState> = {
  running: 'ok', stale: 'stale', other_process: 'idle', update: 'warn', newer: 'warn', absent: 'idle',
};
export const LISTING = 'https://cloud.orcaslicer.com/p/';
const LOCAL_PAGE = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//;

/** What a row offers: "open" (ask it to open its window), "page" (a link to its local page), "tab" (name its tab),
 *  "get" (a link to its Orca Cloud listing) or nothing. Links go only to the listing site or 127.0.0.1/localhost. */
export function companionAction(row: OuiCompanionRow): 'open' | 'page' | 'tab' | 'get' | null {
  if (row.state === 'running' && row.open === 'window') return 'open';
  if (row.state === 'running' && row.open === 'url' && LOCAL_PAGE.test(row.page_url ?? '')) return 'page';
  if (row.state === 'running' && row.open === 'tab') return 'tab';
  if ((row.state === 'absent' || row.state === 'update') && (row.url ?? '').startsWith(LISTING)) return 'get';
  return null;
}
export const companionTone = (row: OuiCompanionRow): OuiState => COMPANION_TONE[row.state as OuiCompanionState] ?? 'idle';
