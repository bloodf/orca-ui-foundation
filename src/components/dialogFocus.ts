// Dialog mounts a fresh Vue transition on open. FocusTrap already focuses [autofocus] on mount.
// Supply the appear hook so Vue doesn't fall back to Dialog's after-enter focus a second time.
// Only recover lost focus, never replace a choice made during the animation (or focus in a child dialog).
export const dialogFocus = {
  transition: {
    onAfterAppear(dialog: Element) {
      const doc = dialog.ownerDocument;
      if (doc.activeElement === doc.body) dialog.querySelector<HTMLElement>('[autofocus]')?.focus();
    },
  },
};
