// A Vite plugin for the plugins' page builds: PrimeVue's component styles ship as indented CSS in JavaScript strings
// ("\n    .p-button {\n        display: inline-flex;…"), which the minifier keeps as they are. This one rewrites those
// strings in PrimeVue's style modules with comments (but /*! licence notes) dropped and whitespace collapsed
// (about 13 kB off a page).
// Only string literals that span lines and look like CSS (braces and a colon or semicolon) change; a space is dropped
// only next to { } ; , or >, so a selector's descendant space, calc() and media queries keep theirs. Quoted CSS strings
// (`content: '. '`) and /*! licence notes are kept as written, and only ASCII whitespace counts: a no-break space is content.
//   import { trimPrimeCss } from '@orca-plugins/ui-foundation/scripts/trim-prime-css.mjs';
//   plugins: [trimPrimeCss(), vue(), viteSingleFile()]
// Only the style modules: @primeuix/styles, @primeuix/themes and primevue/<component>/style. They are a CSS string and
// an export; other modules hold code that a string pattern (not a JavaScript parser) must not touch.
const PRIME = /[\\/]node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?(?:@primeuix[\\/](?:styles|themes)[\\/]|primevue[\\/][^\\/]+[\\/]style[\\/])/;
const MULTILINE_STRING = /"(?:[^"\\\n]|\\.)*\\n(?:[^"\\\n]|\\.)*"/g;

// A CSS string inside the JS literal ('…' or \"…\", escaped since the literal is double-quoted) or a /*! licence note.
// Kept as written. A CSS escape is a JS-escaped backslash and the character after it (itself maybe JS-escaped): an
// escaped quote does not end the string.
const CSS_QUOTED = /('(?:[^'\\]|\\\\(?:\\.|[^\\])|\\.)*'|\\"(?:[^"\\]|\\\\(?:\\.|[^\\])|\\[^"])*\\"|\/\*![^]*?\*\/)/;
// A quoted CSS string or any comment, in the order they come: a comment inside a string is content, and a quote inside a
// comment ("don't") starts no string. Comments go, but /*! licence notes.
const CSS_TOKEN = /'(?:[^'\\]|\\\\(?:\\.|[^\\])|\\.)*'|\\"(?:[^"\\]|\\\\(?:\\.|[^\\])|\\[^"])*\\"|\/\*[^]*?\*\//g;
const squeeze = css => css.replace(/(?:\\[nrt]|[ \t\r\n])+/g, ' ').replace(/ ?([{};,>]) ?/g, '$1');

/** A JavaScript double-quoted string literal (source text) with its CSS whitespace collapsed; any other literal as given. */
export function trimCssLiteral(literal) {
  if (!/[{}]/.test(literal) || !/[;:]/.test(literal)) return literal;
  const body = literal.slice(1, -1).replace(CSS_TOKEN, t => (t.startsWith('/*') && !t.startsWith('/*!') ? '' : t)).split(CSS_QUOTED).map((part, i) => (i % 2 ? part : squeeze(part))).join('');
  return '"' + body + '"';   // a space at either end stays: the literal may be concatenated to another
}

/** Module source with every multi-line CSS string trimmed; null when nothing changed. */
export function trimCssStrings(code) {
  let changed = false;
  const out = code.replace(MULTILINE_STRING, literal => {
    const next = trimCssLiteral(literal);
    if (next !== literal) changed = true;
    return next;
  });
  return changed ? out : null;
}

export function trimPrimeCss() {
  return {
    name: 'oui-trim-prime-css',
    enforce: 'pre',
    transform(code, id) {
      if (!PRIME.test(id) || !/\.m?js$/.test(id.split('?')[0])) return null;
      const out = trimCssStrings(code);
      return out === null ? null : { code: out, map: null };
    },
  };
}
