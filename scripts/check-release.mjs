// A released version names one set of files. When the tag v<version> exists, the committed manifest.json must be that
// tag's: a change to a hashed file after the release (a Renovate update, a fix) needs a new version number first.
//   node scripts/check-release.mjs          fails on a difference (the release step, and CI on a tag push)
//   node scripts/check-release.mjs --warn   reports it as a GitHub warning and passes (CI on pull requests and main)
// On a tag push (GITHUB_REF_TYPE=tag) the tag must also be v<version>. Needs the tags (actions/checkout fetch-depth 0).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Problems as text ([] when fine). tagManifest: the manifest at tag v<version> as text, or null when there is no tag. */
export function releaseProblems(manifest, tagManifest, ref = {}) {
  const out = [];
  const tag = 'v' + manifest.version;
  if (ref.type === 'tag' && ref.name !== tag) out.push(`the tag ${ref.name} is not the package version ${tag}`);
  if (tagManifest == null) return out;
  const released = JSON.parse(tagManifest);
  const changed = [...new Set([...Object.keys(released.files ?? {}), ...Object.keys(manifest.files ?? {})])]
    .filter(f => released.files?.[f] !== manifest.files?.[f]).sort();
  if (changed.length) out.push(`${manifest.version} is released (${tag}) but these files differ from it: ${changed.join(', ')}. Bump the version.`);
  if (JSON.stringify(released.dependencies) !== JSON.stringify(manifest.dependencies)) out.push(`${manifest.version}: peer dependencies differ from ${tag}. Bump the version.`);
  return out;
}

function tagManifest(tag) {
  try { return execFileSync('git', ['show', `refs/tags/${tag}:manifest.json`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { return null; }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8'));
  const problems = releaseProblems(manifest, tagManifest('v' + manifest.version), { type: process.env.GITHUB_REF_TYPE, name: process.env.GITHUB_REF_NAME });
  if (!problems.length) console.log(`Release check: ${manifest.version} ${tagManifest('v' + manifest.version) == null ? 'is not released yet' : 'matches its tag'}.`);
  else if (process.argv.includes('--warn')) problems.forEach(p => console.log(`::warning title=Release check::${p}`));
  else { problems.forEach(p => console.error('Release check: ' + p)); process.exit(1); }
}
