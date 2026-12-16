<template><div class="oui-inputgroupaddon"><slot /></div></template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-inputgroupaddon { display: flex; align-items: center; justify-content: center; min-width: 32.5px; padding: 6.5px; border-block: 1px solid var(--oui-control-border);
    background: var(--oui-surface); color: var(--oui-muted); }
  .oui-inputgroupaddon:first-child { border-left: 1px solid var(--oui-control-border); border-top-left-radius: 4px; border-bottom-left-radius: 4px; }
  .oui-inputgroupaddon:last-child { border-right: 1px solid var(--oui-control-border); border-top-right-radius: 4px; border-bottom-right-radius: 4px; }
}
</style>
