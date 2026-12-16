<template><div class="oui-inputgroup"><slot /></div></template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-inputgroup { display: flex; align-items: stretch; width: 100%; }
  .oui-inputgroup > .oui-input, .oui-inputgroup > .oui-inputnumber, .oui-inputgroup > .oui-select, .oui-inputgroup > .oui-password, .oui-inputgroup > .oui-iconfield {
    flex: 1 1 auto; width: 1%; min-width: 0; }
  /* Joined sides share one edge and lose their rounding. */
  .oui-inputgroup > :not(:first-child), .oui-inputgroup > :not(:first-child) .oui-input, .oui-inputgroup > .oui-inputnumber:not(:first-child) > .oui-input {
    border-top-left-radius: 0; border-bottom-left-radius: 0; }
  .oui-inputgroup > :not(:last-child), .oui-inputgroup > :not(:last-child) .oui-input { border-top-right-radius: 0; border-bottom-right-radius: 0; }
  .oui-inputgroup > .oui-input:not(:first-child), .oui-inputgroup > .oui-select:not(:first-child), .oui-inputgroup > .oui-btn:not(:first-child) { margin-inline-start: -1px; }
  .oui-inputgroup > :focus, .oui-inputgroup > :focus-within { z-index: 1; position: relative; }
}
</style>
