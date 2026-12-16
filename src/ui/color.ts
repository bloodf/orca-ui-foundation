// Hex <-> hue/saturation/brightness, for the colour picker. Hex is six digits without '#'.
export interface Hsb { h: number; s: number; b: number }

export function parseHex(value: unknown): string | null {
  const t = String(value ?? '').replace(/^#/, '').toLowerCase();
  return /^[0-9a-f]{6}$/.test(t) ? t : /^[0-9a-f]{3}$/.test(t) ? [...t].map(c => c + c).join('') : null;
}
export function hexToHsb(hex: string): Hsb {
  const n = parseInt(hex, 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = !d ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s: max ? (d / max) * 100 : 0, b: max * 100 };
}
export function hsbToHex({ h, s, b }: Hsb): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    const v = (b / 100) * (1 - (s / 100) * Math.max(0, Math.min(k, 4 - k, 1)));
    return Math.round(v * 255).toString(16).padStart(2, '0');
  };
  return f(5) + f(3) + f(1);
}
