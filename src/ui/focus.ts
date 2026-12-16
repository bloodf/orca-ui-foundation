// Moving focus as Tab would, for a panel outside the page's own tab order.
const TABBABLE = 'a[href], area[href], button, input, select, textarea, summary, iframe, [tabindex], [contenteditable]:not([contenteditable="false"])';

export function tabbables(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter(el => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled
    && !el.closest('[inert]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
}

/** Focuses the control after (or before) `from`, within the dialog it is in or the page. */
export function focusNext(from: HTMLElement, backwards: boolean): void {
  const scope = from.closest('[role="dialog"], [role="alertdialog"]') ?? document.body;
  const all = tabbables(scope);
  const at = all.indexOf(from);
  const next = at < 0 ? undefined : all[(at + (backwards ? -1 : 1) + all.length) % all.length];
  (next ?? from).focus();
}
