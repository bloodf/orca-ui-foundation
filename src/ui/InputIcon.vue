<template><span class="oui-inputicon"><slot /></span></template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-inputicon { position: absolute; top: 50%; display: flex; width: 14px; height: 14px; margin-top: -7px; line-height: 14px; color: var(--oui-muted); pointer-events: none; z-index: 1; }
  .oui-inputicon:first-child { inset-inline-start: 10px; }
  .oui-inputicon:last-child { inset-inline-end: 10px; }
}
</style>
