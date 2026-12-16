// The controls' own marks (chevron, check, cross, spinner …) on a 14 px grid, so they sit where the text baseline
// expects them at 11 to 14 px. Page icons are components/OuiIcon with icons.ts.
export const GLYPHS = {
  chevronDown: 'M3.5 5.25 7 8.75 10.5 5.25',
  chevronUp: 'M3.5 8.75 7 5.25 10.5 8.75',
  angleDown: 'M4.5 5.85 7 8.15 9.5 5.85',
  angleUp: 'M4.5 8.15 7 5.85 9.5 8.15',
  check: 'M1.45 7.2 5.2 10.9 12.55 3.1',
  minus: 'M2.1 7h9.8',
  times: 'M3.5 3.5l7 7M10.5 3.5l-7 7',
  timesCircle: 'M7 1.2a5.8 5.8 0 1 1 0 11.6A5.8 5.8 0 1 1 7 1.2M4.9 4.9l4.2 4.2M9.1 4.9 4.9 9.1',
  spinner: 'M7 1.2A5.8 5.8 0 1 1 1.2 7',
  search: 'M6.3 1.4a4.9 4.9 0 1 1 0 9.8 4.9 4.9 0 1 1 0-9.8M9.8 9.8l2.8 2.8',
  eye: 'M1.4 7s2-4.2 5.6-4.2 5.6 4.2 5.6 4.2-2 4.2-5.6 4.2S1.4 7 1.4 7M7 5a2 2 0 1 1 0 4 2 2 0 1 1 0-4',
  eyeOff: 'M1.4 7s2-4.2 5.6-4.2 5.6 4.2 5.6 4.2-2 4.2-5.6 4.2S1.4 7 1.4 7M7 5a2 2 0 1 1 0 4 2 2 0 1 1 0-4M2.4 11.6 11.6 2.4',
  sort: 'M2.4 4.8 4.6 2.6 6.8 4.8M4.6 2.6v8.8M7.2 9.2l2.2 2.2 2.2-2.2M9.4 11.4V2.6',
  sortUp: 'M2.4 4.8 4.6 2.6 6.8 4.8M4.6 2.6v8.8M8.2 6h1.6M8.2 8.7h2.6M8.2 11.4h3.7',
  sortDown: 'M2.4 9.2 4.6 11.4 6.8 9.2M4.6 11.4V2.6M8.2 2.6h3.7M8.2 5.3h2.6M8.2 8h1.6',
} as const;
export type GlyphName = keyof typeof GLYPHS;

/*
 * Stroke width in grid units. Below 13 px the 1.05 stroke is under one device pixel, which Skia draws as a fainter
 * hairline, so the small chevrons and checks take a heavier one and keep the weight they have at 14 px.
 */
const SMALL: Partial<Record<GlyphName, number>> = { chevronDown: 1.2, chevronUp: 1.2, angleDown: 1.15, angleUp: 1.15, check: 1.2 };
export const strokeWidth = (name: GlyphName, size: number): number => (size < 13 && SMALL[name]) || 1.05;
