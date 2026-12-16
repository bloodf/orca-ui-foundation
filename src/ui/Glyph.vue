<script setup lang="ts">
import { GLYPHS, strokeWidth, type GlyphName } from './glyphs';
withDefaults(defineProps<{ name: GlyphName; size?: number }>(), { size: 14 });
</script>
<template>
  <svg class="oui-glyph" :data-glyph="name" :width="size" :height="size" viewBox="0 0 14 14" fill="none" stroke="currentColor" :stroke-width="strokeWidth(name, size)"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path :d="GLYPHS[name]" /></svg>
</template>
<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-glyph { display: block; flex: none; overflow: visible; }
  .oui-glyph[data-glyph='spinner'] { animation: oui-turn 2s linear infinite; }
}
</style>
