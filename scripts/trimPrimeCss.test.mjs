// The page-build plugin that collapses PrimeVue's CSS strings (scripts/trim-prime-css.mjs): node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trimCssLiteral, trimCssStrings, trimPrimeCss } from './trim-prime-css.mjs';

const lit = s => JSON.stringify(s);
const value = l => JSON.parse(l);

test('indented CSS collapses; descendant spaces, calc() and media queries keep theirs', () => {
  const css = '\n    .p-button {\n        display: inline-flex;\n        width: calc(100% - 1rem);\n    }\n    .p-a .p-b > .p-c,\n    .p-d { color: red; }\n    @media (min-width: 640px) and (max-width: 960px) {\n        .p-e { gap: 1px 2px; }\n    }\n';
  assert.equal(value(trimCssLiteral(lit(css))),
    ' .p-button{display: inline-flex;width: calc(100% - 1rem);}.p-a .p-b>.p-c,.p-d{color: red;}@media (min-width: 640px) and (max-width: 960px){.p-e{gap: 1px 2px;}}');
});

test('comments go but licence notes; escaped quotes and other escapes stay', () => {
  const out = trimCssLiteral('"/*! Lib v1,  MIT */\\n/* For PrimeVue */\\n.p-x::after {\\n    content: \\"a\\";\\n    font-family: \'x\';\\n}\\n"');
  assert.equal(out, '"/*! Lib v1,  MIT */ .p-x::after{content: \\"a\\";font-family: \'x\';}"');
});

test('a space at either end stays unless a brace or semicolon ends it, for a literal concatenated to another', () => {
  assert.equal(trimCssLiteral('".p-a {\\n  padding-right: "'), '".p-a{padding-right: "');
});

test('a no-break space is content and stays', () => {
  const css = '\n.p-button-icon-only::after {\n    content: "\u00a0";\n}\n';
  assert.equal(value(trimCssLiteral(lit(css))), ' .p-button-icon-only::after{content: "\u00a0";}');
});

test('quoted CSS strings are kept as written', () => {
  const css = "\n.a::before {\n    content: counter(x, decimal) '.  , > ';\n}\n.b::after { content: \"{ ; }\"; }\n";
  assert.equal(value(trimCssLiteral(lit(css))), " .a::before{content: counter(x,decimal) '.  , > ';}.b::after{content: \"{ ; }\";}");
});

test('strings that are not CSS are left alone', () => {
  for (const s of ['"line one\\nline two"', '"{\\n}"', '"a: b"']) assert.equal(trimCssLiteral(s), s);
  assert.equal(trimCssStrings('var a = "x\\ny";'), null);
});

test('a module: every multi-line CSS string changes, the code around it does not', () => {
  const code = 'var style="\\n    .p-a {\\n        color: red;\\n    }\\n";\nvar msg = "plain";\nexport { style };';
  assert.equal(trimCssStrings(code), 'var style=" .p-a{color: red;}";\nvar msg = "plain";\nexport { style };');
});

test('the Vite plugin only touches PrimeVue style modules', () => {
  const { transform } = trimPrimeCss();
  const code = 'var s="\\n.p-a {\\n color: red;\\n}\\n";';
  assert.equal(transform(code, '/app/src/main.js'), null);
  // Minified code is not a string the pattern can find safely: @primeuix/utils once lost a regex's \\r\\n\\t this way.
  assert.equal(transform(code, '/app/node_modules/@primeuix/utils/dist/object/index.mjs'), null);
  assert.equal(transform(code, '/app/node_modules/primevue/dialog/index.mjs'), null);
  assert.equal(transform(code, '/app/node_modules/@primeuix/themes/dist/aura/button/index.mjs').code, 'var s=" .p-a{color: red;}";');
  assert.equal(transform(code, '/app/node_modules/@primeuix/styles/dist/button/index.mjs').code, 'var s=" .p-a{color: red;}";');
  assert.equal(transform(code, '/app/node_modules/.pnpm/primevue@5.0.6/node_modules/primevue/button/style/index.mjs?v=1').code, 'var s=" .p-a{color: red;}";');
});

test('a comment inside a quoted CSS string is content and stays; a quote inside a comment does not start a string', () => {
  assert.equal(trimCssLiteral('"\\n.a { content: \'/* keep */\'; }\\n"'), '" .a{content: \'/* keep */\';}"');
  assert.equal(trimCssLiteral('"\\n.a { content: \\"/* keep */\\"; }\\n"'), '" .a{content: \\"/* keep */\\";}"');
  assert.equal(trimCssLiteral('"\\n/* don\'t */\\n.a { color: red; }\\n"'), '" .a{color: red;}"');
});

test('an escaped double quote inside a double-quoted CSS string does not end it', () => {
  assert.equal(trimCssLiteral('"\\n.a { content: \\"a\\\\\\" /* keep */ b\\"; }\\n"'), '" .a{content: \\"a\\\\\\" /* keep */ b\\";}"');
  assert.equal(trimCssLiteral('"\\n.a { content: \'a\\\\\' /* keep */ b\'; }\\n"'), '" .a{content: \'a\\\\\' /* keep */ b\';}"');
});
