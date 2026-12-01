// OuiSettingsPages exposes `current` (the selected page id, read by u1control's SettingsView) beside `select`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('OuiSettingsPages exposes select and current', () => {
  const src = readFileSync(new URL('../src/components/OuiSettingsPages.vue', import.meta.url), 'utf8');
  assert.match(src, /defineExpose\(\{ select, current \}\)/);
});
