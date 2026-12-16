<script setup lang="ts">
// A column's description; DataTable reads it (and its #header and #body slots) and draws the cells.
defineProps<{
  field?: string; header?: string; sortable?: boolean; sortField?: string; class?: unknown; style?: unknown; headerClass?: unknown; bodyClass?: unknown;
}>();
</script>

<template><!-- drawn by DataTable --></template>
