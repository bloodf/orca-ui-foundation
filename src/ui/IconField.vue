<template><div class="oui-iconfield"><slot /></div></template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-iconfield { display: block; position: relative; }
  .oui-iconfield > .oui-inputicon:first-child ~ .oui-input { padding-inline-start: 34px; }
  .oui-iconfield > .oui-input:first-child ~ .oui-input,
  .oui-iconfield > .oui-input:has(~ .oui-inputicon) { padding-inline-end: 34px; }
}
</style>
