#!/usr/bin/env node
/**
 * Diff the upstream stable-diffusion.cpp docs against catalog.json.
 *
 * Reports:
 *   - NEW model docs upstream that are neither in the catalog nor in ignore.json
 *     (these are candidates to add).
 *   - STALE references: docs the catalog points at that no longer exist upstream
 *     (renamed/removed -> the entry needs fixing).
 *
 * Report-only: never edits the catalog. Exits 0 unless it can't fetch upstream.
 *
 * Env overrides: UPSTREAM_REPO (default "leejet/stable-diffusion.cpp"),
 *                UPSTREAM_REF  (default "master").
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getJSON } from './lib/http.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..', '..', '..', '..'); // skill dir -> repo root
const UPSTREAM_REPO = process.env.UPSTREAM_REPO || 'leejet/stable-diffusion.cpp';
const UPSTREAM_REF = process.env.UPSTREAM_REF || 'master';

function readJSON(p) {
  return JSON.parse(readFileSync(p, 'utf8'));
}

/** "https://.../docs/sd.md" -> "sd.md" */
function docBasename(ref) {
  const m = /\/docs\/([^/?#]+\.md)/.exec(ref || '');
  return m ? m[1] : null;
}

async function listUpstreamDocs() {
  const url = `https://api.github.com/repos/${UPSTREAM_REPO}/git/trees/${UPSTREAM_REF}?recursive=1`;
  const tree = await getJSON(url);
  if (tree.truncated) {
    console.warn('warning: upstream tree response was truncated; doc list may be incomplete');
  }
  return tree.tree
    .filter((e) => e.type === 'blob' && /^docs\/[^/]+\.md$/.test(e.path))
    .map((e) => e.path.slice('docs/'.length))
    .sort();
}

function flattenIgnore(ignore) {
  const out = new Map();
  for (const [group, entries] of Object.entries(ignore)) {
    if (group.startsWith('_') || typeof entries !== 'object') continue;
    for (const [doc, reason] of Object.entries(entries)) out.set(doc, reason);
  }
  return out;
}

const catalog = readJSON(join(REPO_ROOT, 'catalog.json'));
const ignore = flattenIgnore(readJSON(join(__dirname, '..', 'ignore.json')));

// doc -> [model ids that reference it]
const referenced = new Map();
for (const m of catalog) {
  const doc = docBasename(m.reference);
  if (!doc) continue;
  if (!referenced.has(doc)) referenced.set(doc, []);
  referenced.get(doc).push(m.id);
}

const upstream = await listUpstreamDocs();
const upstreamSet = new Set(upstream);

const newDocs = upstream.filter((d) => !referenced.has(d) && !ignore.has(d));
const staleRefs = [...referenced.keys()].filter((d) => !upstreamSet.has(d));

const line = '─'.repeat(64);
console.log(`Upstream: ${UPSTREAM_REPO}@${UPSTREAM_REF}  (${upstream.length} docs)`);
console.log(`Catalog : ${catalog.length} models -> ${referenced.size} referenced docs`);
console.log(`Ignored : ${ignore.size} docs (see ignore.json)`);
console.log(line);

if (newDocs.length === 0) {
  console.log('✓ No new model docs. Catalog is in sync with upstream + ignore list.');
} else {
  console.log(`▲ ${newDocs.length} doc(s) upstream are neither in the catalog nor ignored:`);
  for (const d of newDocs) {
    console.log(`    ${d}`);
    console.log(`      raw:  https://raw.githubusercontent.com/${UPSTREAM_REPO}/${UPSTREAM_REF}/docs/${d}`);
  }
  console.log('  -> Read each doc. If it is an in-scope txt2img/edit model, add catalog');
  console.log('     entr(ies) per reference.md. If not, add it to ignore.json with a reason.');
}

console.log(line);
if (staleRefs.length === 0) {
  console.log('✓ Every catalog reference points at a doc that still exists upstream.');
} else {
  console.log(`✗ ${staleRefs.length} catalog reference(s) no longer exist upstream (renamed/removed):`);
  for (const d of staleRefs) {
    console.log(`    ${d}  <- used by: ${referenced.get(d).join(', ')}`);
  }
  console.log('  -> Update the affected entries (new doc path) or remove them.');
}
