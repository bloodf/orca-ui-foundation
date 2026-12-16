// Formatting and reading numbers as InputNumber shows them.
export interface NumberOptions {
  locale?: string; mode?: 'decimal' | 'currency'; currency?: string; useGrouping?: boolean;
  minFractionDigits?: number; maxFractionDigits?: number; prefix?: string; suffix?: string; min?: number;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function numberFormat(options: NumberOptions) {
  const base: Intl.NumberFormatOptions = { style: options.mode === 'currency' ? 'currency' : 'decimal', currency: options.mode === 'currency' ? options.currency : undefined,
    useGrouping: options.useGrouping ?? true };
  const digits = { ...base, minimumFractionDigits: options.minFractionDigits,
    // A minimum above the style's own maximum raises the maximum with it, as Intl requires.
    maximumFractionDigits: options.maxFractionDigits ?? (options.minFractionDigits !== undefined && options.minFractionDigits > 3 ? options.minFractionDigits : undefined) };
  const full = new Intl.NumberFormat(options.locale, digits);
  const maxDigits = full.resolvedOptions().maximumFractionDigits ?? 3;
  const whole = new Intl.NumberFormat(options.locale, { ...base, minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const parts = new Intl.NumberFormat(options.locale, { useGrouping: true, minimumFractionDigits: 1 }).formatToParts(-11111.1);
  const decimalSign = parts.find(p => p.type === 'decimal')?.value ?? '.';
  const groupSign = parts.find(p => p.type === 'group')?.value ?? ',';
  const minusSign = parts.find(p => p.type === 'minusSign')?.value ?? '-';
  const prefix = options.prefix ?? '', suffix = options.suffix ?? '';
  const affixes = options.mode === 'currency'
    ? full.formatToParts(1).filter(p => p.type === 'currency' || p.type === 'literal').map(p => p.value) : [];

  /** The number's own characters of a shown text: digits, "-" and "." for the decimal sign. `keyed`: a single key,
   *  where "." and "," only count when they are this locale's decimal sign. */
  function canonical(shown: string, keyed = false): string {
    let s = shown;
    if (!keyed) {
      if (prefix && s.startsWith(prefix)) s = s.slice(prefix.length);
      else if (prefix) s = s.replace(new RegExp('^' + escape(prefix.trim())), '');
      if (suffix) {
        // A caret inside the suffix leaves a partial one behind.
        for (let n = suffix.length; n > 0; n--) if (s.endsWith(suffix.slice(0, n))) { s = s.slice(0, -n); break; }
        if (s && suffix.includes(s) && !/\d/.test(s)) s = '';
      }
      for (const a of affixes) if (a.trim()) s = s.split(a).join('');
    }
    let out = '';
    for (const ch of s) {
      if (/\d/.test(ch)) out += ch;
      else if (ch === decimalSign) out += '.';
      else if (ch === '-' || ch === minusSign) out += '-';
    }
    return out;
  }
  /** One leading minus, one decimal point, at most the allowed decimals. */
  function tidy(s: string): string {
    const negative = s.startsWith('-') && (options.min === undefined || options.min < 0);
    const body = s.replace(/-/g, '');
    const [int, ...rest] = body.split('.');
    const dot = maxDigits > 0 && rest.length > 0;
    return (negative ? '-' : '') + int + (dot ? '.' + rest.join('').slice(0, maxDigits) : '');
  }
  /** The text shown while `s` is being typed, and its value. */
  function typed(s: string, allowEmpty: boolean): { shown: string; value: number | null } {
    const negative = s.startsWith('-');
    const [int = '', fraction] = s.replace('-', '').split('.');
    if (int === '' && fraction === undefined) {
      if (negative) return { shown: prefix + minusSign + suffix, value: null };
      return allowEmpty ? { shown: '', value: null } : { shown: display(0), value: 0 };
    }
    const trimmed = int.replace(/^0+(?=\d)/, '') || '0';
    let body = whole.formatToParts(Number(trimmed)).filter(p => p.type === 'integer' || p.type === 'group').map(p => p.value).join('');
    if (fraction !== undefined) body += decimalSign + fraction;
    const sample = full.formatToParts(negative ? -1 : 1);
    const shown = sample.map(p => (p.type === 'integer' ? body : p.type === 'fraction' || p.type === 'decimal' ? '' : p.value)).join('');
    const value = Number((negative ? '-' : '') + trimmed + (fraction ? '.' + fraction : ''));
    return { shown: prefix + shown + suffix, value: Number.isFinite(value) ? value : null };
  }
  function display(value: number | null | undefined): string {
    return value === null || value === undefined || !Number.isFinite(value) ? '' : prefix + full.format(value) + suffix;
  }
  /** The number a text shows (also a pasted one), rounded to the allowed decimals; null when it has none. */
  function parse(shown: string): number | null {
    const s = tidy(canonical(shown.trim().replace(new RegExp(escape(groupSign), 'g'), '')));
    if (!/\d/.test(s)) return null;
    const value = Number(s);
    return Number.isFinite(value) ? value : null;
  }
  /** Where the caret goes in `shown` after its first `count` significant characters. */
  function caretAfter(shown: string, count: number): number {
    let seen = 0, i = shown.startsWith(prefix) ? prefix.length : 0;
    const end = shown.endsWith(suffix) ? shown.length - suffix.length : shown.length;
    while (i < end && seen < count) {
      const ch = shown[i++];
      if (/\d/.test(ch) || ch === decimalSign || ch === minusSign || ch === '-') seen++;
    }
    return i;
  }

  return {
    decimalSign, decimals: maxDigits > 0, negative: options.min === undefined || options.min < 0,
    canonical, tidy, typed, display, parse, caretAfter,
    plain: (value: number) => String(value).replace('.', decimalSign),
    /** Whether typing made more decimals than allowed: the key is then ignored. */
    tooLong: (s: string) => (s.split('.')[1]?.length ?? 0) > maxDigits,
  };
}
