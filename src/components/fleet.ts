import type { OuiState } from './OuiStatus.vue';

/** OuiFleet's order of states: what needs a look first, offline last. */
export const FLEET_ORDER: readonly OuiState[] = ['error', 'warn', 'pending', 'busy', 'connecting', 'stale', 'ok', 'idle', 'offline'];
const rank = (s: OuiState) => FLEET_ORDER.indexOf(s);

/** The printers by FLEET_ORDER, the given order kept within a state (a new array). */
export function fleetSort<T extends { state: OuiState }>(printers: readonly T[]): T[] {
  return [...printers].sort((a, b) => rank(a.state) - rank(b.state));
}

/** One entry per state present, in FLEET_ORDER: its count and word (`words`, else the first printer's own label). */
export function fleetCounts(printers: readonly { state: OuiState; stateLabel: string }[], words: Partial<Record<OuiState, string>> = {}) {
  return FLEET_ORDER.flatMap(state => {
    const of = printers.filter(p => p.state === state);
    return of.length ? [{ state, count: of.length, label: words[state] ?? of[0].stateLabel }] : [];
  });
}
