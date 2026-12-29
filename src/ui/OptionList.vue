<script setup lang="ts">
// The options of the popover lists (Select, MultiSelect): the rows, their ARIA state and virtual scrolling.
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import VirtualScroller from './VirtualScroller.vue';
import { uiLocale } from '../uiLocale';
import type { Row } from './options';

const props = defineProps<{
  id: string; rows: Row[]; focused: number; isSelected: (row: Row) => boolean; scrollHeight: string; itemSize?: number;
  loading?: boolean; multiple?: boolean; ariaLabel?: string; ariaLabelledby?: string; emptyText: string;
}>();
const emit = defineEmits<{ choose: [index: number, event: Event]; hover: [index: number] }>();
const scroller = ref<InstanceType<typeof VirtualScroller> | null>(null);
let list: HTMLElement | null = null;
const total = computed(() => props.rows.filter(r => !r.group).length);

function reveal(index: number): void {
  if (index < 0) return;
  if (props.itemSize) scroller.value?.scrollToIndex(index);
  else list?.querySelector(`[data-row="${index}"]`)?.scrollIntoView({ block: 'nearest' });
}
watch(() => props.focused, i => void nextTick(() => reveal(i)));
// The list opens at the focused (chosen) row.
onMounted(() => void nextTick(() => reveal(props.focused)));
defineExpose({ reveal });
</script>

<template>
  <VirtualScroller ref="scroller" class="oui-list-container" :items="rows" :item-size="itemSize ?? 0" :disabled="!itemSize" :scroll-height="scrollHeight"
    :style="itemSize ? undefined : { maxHeight: scrollHeight }">
    <template #content="{ items, contentRef, contentStyle, styleClass, first }">
      <ul :id="id" :ref="(el: any) => { list = el; contentRef(el); }" :class="['oui-options', styleClass]" :style="contentStyle" role="listbox" :aria-busy="loading || undefined"
        :aria-multiselectable="multiple || undefined" :aria-label="ariaLabel" :aria-labelledby="ariaLabelledby">
        <template v-for="(row, i) in (items as Row[])" :key="first + i">
          <li v-if="row.group" class="oui-option-group" role="presentation" :style="itemSize ? { height: itemSize + 'px' } : undefined">
            <slot name="optiongroup" :option="row.option" :index="row.index">{{ row.label }}</slot>
          </li>
          <li v-else :id="`${id}_${row.index}`" role="option" :data-row="first + i"
            :class="['oui-option', { 'oui-option-selected': isSelected(row), 'oui-option-focused': focused === first + i, 'oui-option-disabled': row.disabled }]"
            :style="itemSize ? { height: itemSize + 'px' } : undefined" :aria-selected="isSelected(row)" :aria-disabled="row.disabled || undefined"
            :aria-setsize="total" :aria-posinset="row.position ?? row.index + 1" :aria-label="typeof row.label === 'string' ? row.label : undefined"
            @click="emit('choose', first + i, $event)" @mousemove="emit('hover', first + i)" @mousedown.prevent>
            <slot name="option" :option="row.option" :index="row.index" :selected="isSelected(row)"><span class="oui-option-label">{{ row.label }}</span></slot>
          </li>
        </template>
        <li v-if="!rows.length" class="oui-option-empty" role="option" aria-disabled="true"><template v-if="loading">{{ uiLocale().loading }}</template><slot v-else name="empty">{{ emptyText }}</slot></li>
      </ul>
    </template>
  </VirtualScroller>
</template>
