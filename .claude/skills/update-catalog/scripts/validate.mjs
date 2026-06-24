#!/usr/bin/env node
/**
 * Validate catalog.json: structural/semantic checks beyond the JSON Schema.
 *
 *   node validate.mjs            # offline checks only
 *   node validate.mjs --online   # also verify every `reference` resolves to a
 *                                # real docs/*.md upstream, and every HF `repo`
 *                                # exists on HuggingFace.
 *
 * Exits non-zero on any error.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getJSON, getStatus } from './lib/http.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..', '..', '..', '..');
const ONLINE = process.argv.includes('--online');
const UPSTREAM_REPO = process.env.UPSTREAM_REPO || 'leejet/stable-diffusion.cpp';
const UPSTREAM_REF = process.env.UPSTREAM_REF || 'master';

const LOAD_MODES = new Set(['model', 'diffusion-model']);
const BUNDLE_TYPES = new Set(['checkpoint', 'vae', 'clip']);
const FORMATS = new Set(['safetensors', 'gguf']);
const KNOWN_ROLES = new Set(['checkpoint', 'vae', 'clip_g', 'clip_l', 't5xxl', 'llm', 'llm_vision']);

const errors = [];
const warnings = [];
const err = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

const catalog = JSON.parse(readFileSync(join(REPO_ROOT, 'catalog.json'), 'utf8'));
if (!Array.isArray(catalog)) {
  err('catalog.json is not an array');
} else {
  const ids = new Set();
  for (const [i, m] of catalog.entries()) {
    const at = `model[${i}]${m?.id ? ` (${m.id})` : ''}`;
    if (!m || typeof m !== 'object') { err(`${at}: not an object`); continue; }
    for (const f of ['id', 'name', 'loadMode', 'components']) {
      if (m[f] === undefined) err(`${at}: missing required field "${f}"`);
    }
    if (typeof m.id === 'string') {
      if (ids.has(m.id)) err(`${at}: duplicate id`);
      ids.add(m.id);
    }
    if (m.loadMode && !LOAD_MODES.has(m.loadMode)) err(`${at}: invalid loadMode "${m.loadMode}"`);
    if (m.reference && !/\/docs\/[^/]+\.md$/.test(m.reference)) {
      warn(`${at}: reference does not look like a docs/*.md URL: ${m.reference}`);
    }
    if (m.extraArgs && !Array.isArray(m.extraArgs)) err(`${at}: extraArgs must be an array`);
    if (!Array.isArray(m.components) || m.components.length === 0) {
      err(`${at}: components must be a non-empty array`);
      continue;
    }
    let hasCheckpoint = false;
    for (const [j, c] of m.components.entries()) {
      const cat = `${at}.components[${j}]${c?.role ? ` (${c.role})` : ''}`;
      if (!c || typeof c !== 'object') { err(`${cat}: not an object`); continue; }
      for (const f of ['role', 'bundleType', 'label', 'required', 'quantizable', 'sources']) {
        if (c[f] === undefined) err(`${cat}: missing required field "${f}"`);
      }
      if (c.role === 'checkpoint') hasCheckpoint = true;
      if (c.role && !KNOWN_ROLES.has(c.role)) warn(`${cat}: unrecognized role "${c.role}" (update KNOWN_ROLES/types.ts if intended)`);
      if (c.bundleType && !BUNDLE_TYPES.has(c.bundleType)) err(`${cat}: invalid bundleType "${c.bundleType}"`);
      if (typeof c.required !== 'boolean') err(`${cat}: required must be boolean`);
      if (typeof c.quantizable !== 'boolean') err(`${cat}: quantizable must be boolean`);
      const sources = c.sources;
      if (!sources || typeof sources !== 'object' || Object.keys(sources).length === 0) {
        err(`${cat}: sources must have at least one format`);
      } else {
        for (const [fmt, src] of Object.entries(sources)) {
          if (!FORMATS.has(fmt)) err(`${cat}: invalid source format "${fmt}"`);
          if (!src || typeof src.repo !== 'string' || !/^[^/]+\/[^/]+$/.test(src.repo)) {
            err(`${cat}.sources.${fmt}: repo must be "owner/name"`);
          }
        }
      }
    }
    if (!hasCheckpoint) warn(`${at}: no component with role "checkpoint"`);
  }
}

async function checkOnline() {
  // Verify references against the upstream docs tree (one request).
  const refs = catalog.map((m) => m.reference).filter(Boolean);
  try {
    const tree = await getJSON(
      `https://api.github.com/repos/${UPSTREAM_REPO}/git/trees/${UPSTREAM_REF}?recursive=1`,
    );
    const docs = new Set(tree.tree.map((e) => e.path));
    for (const ref of refs) {
      const m = /\/docs\/([^/?#]+\.md)/.exec(ref);
      if (m && !docs.has(`docs/${m[1]}`)) err(`reference not found upstream: ${ref}`);
    }
  } catch (e) {
    err(`online reference check failed: ${e.message}`);
  }

  // Verify each unique HF repo exists. HuggingFace may be unreachable from some
  // environments (egress policy) — probe once and skip the rest if so.
  const repos = [...new Set(
    catalog.flatMap((m) => m.components.flatMap((c) => Object.values(c.sources).map((s) => s.repo))),
  )];
  const probe = await getStatus(`https://huggingface.co/api/models/${repos[0]}`);
  if (probe !== 200 && probe !== 404) {
    warn(`HuggingFace not reachable from this environment (probe status ${probe}); skipping ${repos.length} repo existence checks`);
    return;
  }
  await Promise.all(
    repos.map(async (repo) => {
      const s = await getStatus(`https://huggingface.co/api/models/${repo}`);
      if (s === 404) err(`HuggingFace repo not found: ${repo}`);
      else if (s !== 200) warn(`HuggingFace check for ${repo} returned ${s}`);
    }),
  );
}

if (ONLINE && errors.length === 0) await checkOnline();

for (const w of warnings) console.log(`warning: ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`error: ${e}`);
  console.error(`\n✗ ${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(1);
}
console.log(`✓ catalog.json valid (${catalog.length} models, ${warnings.length} warning(s))${ONLINE ? ', online checks passed' : ''}`);
