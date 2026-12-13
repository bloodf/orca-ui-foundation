// The PrimeUI key in src/license.ts expires; installed pages then show PrimeVue's "Invalid PrimeUI License" banner.
// npm run check (scripts/check.mjs) fails when it expires within DAYS_LEFT days, or when PRIMEUI_LICENSE_EXPIRES does not
// say the key's own expiry date: renew the key, release a new foundation and rebuild every plugin in time.
export const DAYS_LEFT = 90;

/** Problems as text ([] when fine). source: src/license.ts; now: ms. */
export function licenseProblems(source, now = Date.now()) {
  const key = /PRIMEUI_LICENSE =\s*'([^']+)'/.exec(source)?.[1];
  const said = /PRIMEUI_LICENSE_EXPIRES = '([^']+)'/.exec(source)?.[1];
  if (!key) return ['src/license.ts has no PRIMEUI_LICENSE'];
  let claims;
  try { claims = JSON.parse(Buffer.from(key.split('.')[0], 'base64url').toString('utf8')); } catch { return ['the PrimeUI key does not decode']; }
  if (typeof claims.exp !== 'number') return ['the PrimeUI key has no expiry'];
  const expires = new Date(claims.exp * 1000).toISOString().slice(0, 10);
  const out = [];
  // The stated date is a calendar day (the key's exp, 2027-11-14 00:52 UTC, is 2027-11-13 in the Americas): a day either way.
  if (!(Math.abs(Date.parse(said) - claims.exp * 1000) < 2 * 86400000)) out.push(`PRIMEUI_LICENSE_EXPIRES is ${said}, the key expires ${expires}`);
  const days = Math.floor((claims.exp * 1000 - now) / 86400000);
  if (days < DAYS_LEFT) out.push(`the PrimeUI key (type ${claims.type}) expires ${expires}, in ${days} days: renew it, release a new foundation and rebuild every plugin`);
  return out;
}
