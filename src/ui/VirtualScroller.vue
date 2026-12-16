<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue';

// Renders only the rows in view (and a few around them) of a list whose rows are all `itemSize` high.
const props = withDefaults(defineProps<{ items?: any[]; itemSize: number; scrollHeight?: string; disabled?: boolean; overscan?: number }>(), { items: () => [], overscan: 5 });
const emit = defineEmits<{ 'scroll-index-change': [range: { first: number; last: number }]; scroll: [event: Event] }>();
const root = ref<HTMLElement | null>(null);
const content = ref<HTMLElement | null>(null);
const top = ref(0);
const height = ref(0);

const first = computed(() => (props.disabled ? 0 : Math.max(0, Math.min(Math.floor(top.value / props.itemSize) - props.overscan, Math.max(0, props.items.length - 1)))));
const last = computed(() => (props.disabled ? props.items.length
  : Math.min(props.items.length, Math.ceil((top.value + (height.value || 200)) / props.itemSize) + props.overscan)));
const visible = computed(() => props.items.slice(first.value, last.value));
watch([first, last], () => emit('scroll-index-change', { first: first.value, last: last.value }));

function measure(): void { if (root.value) height.value = root.value.clientHeight; }
function onScroll(event: Event): void {
  top.value = root.value!.scrollTop;
  emit('scroll', event);
}
/** Scrolls just enough to show row `index` whole. */
function scrollToIndex(index: number): void {
  const el = root.value;
  if (!el || index < 0) return;
  measure();
  const from = index * props.itemSize;
  if (from < el.scrollTop) el.scrollTop = from;
  else if (from + props.itemSize > el.scrollTop + el.clientHeight) el.scrollTop = from + props.itemSize - el.clientHeight;
  top.value = el.scrollTop;
}
let observer: ResizeObserver | undefined, frame = 0;
// Measured on the next frame: redrawing the rows inside the observer's callback can resize what another observer on the
// page watches in the same frame ("ResizeObserver loop completed with undelivered notifications" as a page error).
const remeasure = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
function unobserve(): void { observer?.disconnect(); observer = undefined; cancelAnimationFrame(frame); }
// A disabled scroller renders every row, so its size is of no interest: only an active one is watched.
function observe(): void {
  unobserve();
  if (props.disabled) return;
  measure();
  if (typeof ResizeObserver !== 'undefined') { observer = new ResizeObserver(remeasure); observer.observe(root.value!); }
}
onMounted(() => {
  observe();
  watch(() => props.disabled, observe, { flush: 'post' });
});
onBeforeUnmount(unobserve);
const setContent = (el: Element | ComponentPublicInstance | null) => { content.value = el as HTMLElement | null; };
const contentStyle = computed(() => (props.disabled ? {} : { transform: `translate3d(0, ${first.value * props.itemSize}px, 0)` }));
defineExpose({ scrollToIndex });
</script>

<template>
  <div ref="root" :class="['oui-virtualscroller', { 'oui-virtualscroller-off': disabled }]" :style="disabled ? undefined : { height: scrollHeight }" @scroll.passive="onScroll">
    <slot name="content" :items="visible" :content-ref="setContent" :content-style="contentStyle" style-class="oui-virtualscroller-content" :first="first">
      <div :ref="setContent" class="oui-virtualscroller-content" :style="contentStyle">
        <slot v-for="(item, i) in visible" name="item" :item="item" :index="first + i" />
      </div>
    </slot>
    <div v-if="!disabled" class="oui-virtualscroller-spacer" :style="{ height: items.length * itemSize + 'px' }" aria-hidden="true" />
  </div>
</template>

<style>
@layer theme, base, components, utilities;
@layer components {
  /* As in 5.x: an active scroller never takes its size from its rows, and a disabled one is no scroll container (a sticky
     header inside sticks to the page's own). */
  .oui-virtualscroller { outline: none; }
  .oui-virtualscroller:not(.oui-virtualscroller-off) { position: relative; overflow: auto; contain: strict; transform: translateZ(0); }
  .oui-virtualscroller:not(.oui-virtualscroller-off) > .oui-virtualscroller-content { position: absolute; top: 0; left: 0; min-width: 100%; }
  .oui-virtualscroller-spacer { position: absolute; top: 0; left: 0; width: 1px; pointer-events: none; }
}
</style>
