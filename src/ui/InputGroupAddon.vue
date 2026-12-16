<template><div class="oui-inputgroupaddon"><slot /></div></template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-inputgroupaddon { display: flex; align-items: center; justify-content: center; min-width: 32.5px; padding: 6.5px; border-block: 1px solid var(--oui-control-border);
    background: var(--oui-surface); color: var(--oui-muted); }
  .oui-inputgroupaddon:first-child { border-inline-start: 1px solid var(--oui-control-border); border-start-start-radius: 4px; border-end-start-radius: 4px; }
  .oui-inputgroupaddon:last-child { border-inline-end: 1px solid var(--oui-control-border); border-start-end-radius: 4px; border-end-end-radius: 4px; }
}
</style>
