<script setup lang="ts">
// A swatch that opens a saturation/brightness square and a hue strip. The value is six hex digits, no '#'.
import { computed, ref, useAttrs, watch } from 'vue';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui';
import { uiLocale } from '../uiLocale';
import { cn } from './utils';
import { hexToHsb, hsbToHex, parseHex } from './color';
import './overlay.css';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{
  modelValue?: string | null; format?: 'hex'; disabled?: boolean; defaultColor?: string; inputId?: string; ariaLabel?: string;
  pt?: { preview?: Record<string, unknown>; panel?: Record<string, unknown> };
}>(), { format: 'hex', defaultColor: 'ff0000' });
const emit = defineEmits<{ 'update:modelValue': [value: string]; change: [event: { originalEvent: Event; value: string }]; show: []; hide: [] }>();
const attrs = useAttrs();

const open = ref(false);
let stopDrag: (() => void) | undefined;
watch(() => props.disabled, disabled => {
  if (disabled) {
    stopDrag?.();
    open.value = false;
  }
});
watch(open, on => (on ? emit('show') : emit('hide')));
const hex = computed(() => parseHex(props.modelValue) ?? parseHex(props.defaultColor) ?? 'ff0000');
const colour = ref(hexToHsb(hex.value));
// A value from outside moves the handles; our own, rounded to hex, does not move the hue under the pointer.
watch(hex, v => { if (hsbToHex(colour.value) !== v) colour.value = hexToHsb(v); });

function set(next: Partial<typeof colour.value>, event: Event): void {
  if (props.disabled) return;
  colour.value = { ...colour.value, ...next };
  const value = hsbToHex(colour.value);
  emit('update:modelValue', value);
  emit('change', { originalEvent: event, value });
}
const clamp = (v: number, max = 100) => Math.min(max, Math.max(0, v));
function drag(event: PointerEvent, pick: (x: number, y: number, e: Event) => void): void {
  if (props.disabled) return;
  stopDrag?.();
  const el = event.currentTarget as HTMLElement;
  const at = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    pick(clamp(((e.clientX - r.left) / r.width) * 100), clamp(((e.clientY - r.top) / r.height) * 100), e);
  };
  event.preventDefault();
  el.focus({ preventScroll: true });
  el.setPointerCapture?.(event.pointerId);
  const stop = () => {
    el.removeEventListener('pointermove', at);
    el.removeEventListener('pointerup', stop);
    el.removeEventListener('pointercancel', stop);
    if (el.hasPointerCapture?.(event.pointerId)) el.releasePointerCapture(event.pointerId);
    stopDrag = undefined;
  };
  stopDrag = stop;
  el.addEventListener('pointermove', at);
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointercancel', stop);
  at(event);
}
const pickArea = (x: number, y: number, e: Event) => set({ s: x, b: 100 - y }, e);
const pickHue = (_x: number, y: number, e: Event) => set({ h: clamp(360 - y * 3.6, 359.999) }, e);
function onAreaKey(event: KeyboardEvent): void {
  const by = event.shiftKey ? 10 : 1;
  const move = { ArrowLeft: { s: -by }, ArrowRight: { s: by }, ArrowUp: { b: by }, ArrowDown: { b: -by } }[event.key] as { s?: number; b?: number } | undefined;
  if (!move) return;
  event.preventDefault();
  set({ s: clamp(colour.value.s + (move.s ?? 0)), b: clamp(colour.value.b + (move.b ?? 0)) }, event);
}
function onHueKey(event: KeyboardEvent): void {
  const by = event.shiftKey ? 10 : 1;
  const move = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? by : event.key === 'ArrowDown' || event.key === 'ArrowLeft' ? -by : 0;
  if (!move) return;
  event.preventDefault();
  set({ h: (colour.value.h + move + 360) % 360 }, event);
}
const sliderName = (name: string) => [props.ariaLabel, name].filter(Boolean).join(' · ');
const passed = computed(() => { const { class: _, ...rest } = attrs; return rest; });
</script>

<template>
  <PopoverRoot v-model:open="open">
    <div v-bind="passed" :class="cn('oui-colorpicker', disabled && 'oui-disabled', attrs.class as never)">
      <PopoverTrigger as-child>
        <button :id="inputId" type="button" class="oui-colorpicker-preview" :style="{ backgroundColor: '#' + hex }" :disabled="disabled" :aria-label="ariaLabel"
          v-bind="pt?.preview" />
      </PopoverTrigger>
    </div>
    <PopoverPortal>
      <PopoverContent class="oui-overlay oui-colorpicker-panel app-chrome" align="start" :collision-padding="8" sticky="always" :side-offset="2" data-oui-overlay="colorpicker" v-bind="pt?.panel">
        <div class="oui-colorpicker-area" tabindex="0" role="slider" :aria-label="sliderName(uiLocale().colourArea)" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(colour.s)"
          :aria-valuetext="`${uiLocale().saturation} ${Math.round(colour.s)}%, ${uiLocale().brightness} ${Math.round(colour.b)}%, #${hex}`" :style="{ backgroundColor: `hsl(${colour.h} 100% 50%)` }" @pointerdown="drag($event, pickArea)" @keydown="onAreaKey">
          <div class="oui-colorpicker-area-handle" :style="{ left: colour.s + '%', top: (100 - colour.b) + '%' }" />
        </div>
        <div class="oui-colorpicker-hue" tabindex="0" role="slider" :aria-label="sliderName(uiLocale().hue)" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="359"
          :aria-valuenow="Math.min(359, Math.round(colour.h))" @pointerdown="drag($event, pickHue)" @keydown="onHueKey">
          <div class="oui-colorpicker-hue-handle" :style="{ top: (100 - colour.h / 3.6) + '%' }" />
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  .oui-colorpicker { display: inline-block; }
  .oui-colorpicker-preview { width: 19.5px; height: 19.5px; padding: 0; border: 0; border-radius: 4px; cursor: pointer; }
  .oui-colorpicker-preview:disabled { cursor: default; }
  .oui-colorpicker-panel { position: relative; width: 193px; height: 166px; }
  .oui-colorpicker-area { position: absolute; top: 8px; left: 8px; right: 33px; bottom: 8px; cursor: crosshair; touch-action: none;
    background-image: linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent); }
  .oui-colorpicker-area-handle { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border: 1px solid #fff; border-radius: 50%; pointer-events: none; }
  .oui-colorpicker-hue { position: absolute; top: 8px; right: 8px; width: 17px; bottom: 8px; opacity: .8; cursor: pointer; touch-action: none;
    background: linear-gradient(to top, #f00 0, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%); }
  .oui-colorpicker-hue-handle { position: absolute; left: -2px; width: 21px; height: 10px; margin-top: -5px; border: 1px solid #fff; border-radius: 2px; pointer-events: none; }
}
</style>
