// The toolhead art helper (src/toolhead.ts): node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOOLHEAD_SVG, toolheadSvg } from '../src/toolhead.ts';

const FILE = readFileSync(new URL('../assets/toolhead/toolhead.svg', import.meta.url), 'utf8');
const fill = svg => /<g id="filament" fill="([^"]*)"/.exec(svg)[1];

test('the helper carries assets/toolhead/toolhead.svg as it is', () => {
  assert.equal(TOOLHEAD_SVG, FILE.trim());
  assert.equal(fill(TOOLHEAD_SVG), '#f6cf27');
});

test('the filament group takes the slot colour; anything else keeps the drawn colour or shows none', () => {
  assert.equal(fill(toolheadSvg('#C12E1F')), '#c12e1f');
  assert.equal(fill(toolheadSvg('c12e1fff')), '#c12e1f');
  assert.equal(fill(toolheadSvg()), '#f6cf27');
  assert.equal(fill(toolheadSvg(null)), '#f6cf27');
  assert.equal(fill(toolheadSvg('none')), 'none');                       // an empty slot: no filament drawn
  assert.equal(fill(toolheadSvg('red" onload="alert(1)')), '#f6cf27');   // not a colour: never written into the svg
  assert.equal(toolheadSvg('#000000').split('<g id="filament"').length, 2);
});

test('size and accessible name', () => {
  const svg = toolheadSvg('#00ff00', { size: 48, label: 'T1 <PLA>' });
  assert.match(svg, /^<svg [^>]*width="48" height="48"/);
  assert.match(svg, /role="img" aria-label="T1 &lt;PLA&gt;"/);
  assert.match(toolheadSvg('#00ff00'), /aria-hidden="true"/);
  for (const label of ["T1 $' PLA", 'T1 $$ $` PLA']) {   // replacement patterns stay text
    const out = toolheadSvg('#00ff00', { label });
    assert.equal(out.split('<svg ').length, 2, label);
    assert.ok(out.includes(`aria-label="${label}"`), label);
  }
  assert.doesNotMatch(TOOLHEAD_SVG, /<script|<text|<image|<foreignObject|href="(?!#)|url\((?!#)/);   // only its own #ids
});
