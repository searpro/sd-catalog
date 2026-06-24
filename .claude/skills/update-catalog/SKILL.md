---
name: update-catalog
description: Update catalog.json from the upstream stable-diffusion.cpp docs. Use when syncing the sd-api model catalog with stable-diffusion.cpp — adding newly-documented models, removing/renaming entries whose docs moved, or refreshing a model's HuggingFace repos and defaults. Triggers include "update the catalog", "sync with stable-diffusion.cpp", "add the new <model>", "check for new models".
---

# Update the catalog from stable-diffusion.cpp

`catalog.json` (repo root) mirrors the model docs in
[leejet/stable-diffusion.cpp `docs/`](https://github.com/leejet/stable-diffusion.cpp/tree/master/docs).
Each catalog model's `reference` points at the doc it came from. This skill
diffs upstream docs against the catalog and adds/updates entries, keeping the
shape defined by `types.ts` / `catalog.schema.json`.

## Steps

### 1. See what changed

```bash
node .claude/skills/update-catalog/scripts/check.mjs
```

It needs network (calls the GitHub API for the upstream doc tree) and reports:

- **NEW model docs** — upstream docs that are neither referenced by the catalog
  nor listed in `ignore.json`. Each is a candidate to add (or to ignore).
- **STALE references** — catalog entries whose doc was renamed/removed upstream.

If both are empty, the catalog is in sync — stop and report that.

### 2. For each NEW doc, decide: add or ignore

Read the raw doc (the script prints its `raw:` URL; fetch with `curl`/WebFetch).

- **Out of scope** (video, reference-image-only, upscaler, a feature not a
  model — see `reference.md` "Scope"): add it to `ignore.json` under the right
  group with a one-line reason. Done.
- **In scope** (a txt2img or image-edit model): build the catalog entr(ies).
  Read **`reference.md`** for the full field-by-field mapping. In short:
  - One entry **per variant** the doc covers (dev/schnell/turbo/base/sizes).
  - `loadMode` from the example command (`--diffusion-model` vs `-m`).
  - `components` from the "Download weights" list (checkpoint, vae, clip/llm
    encoders), each with `safetensors`/`gguf` `sources` (`repo`, optional
    `path`, optional `match`).
  - `defaults` / `edit` / `extraArgs` from the "Run" example command.
  - Reuse the shared HF sources and match the encoding of the closest existing
    model. Insert next to its family in the existing order.

### 3. For each STALE reference

The doc was renamed or removed upstream. Open the affected entries (the script
prints which ids) and either update `reference` (and any moved repos) to the new
doc, or remove the entries if the model is gone. Confirm removals with the user.

### 4. Validate

```bash
node .claude/skills/update-catalog/scripts/validate.mjs --online
```

Offline checks: required fields, enums (`loadMode`, `bundleType`, format),
unique ids, every component has ≥1 source with an `owner/name` repo. `--online`
also confirms every `reference` resolves to a real upstream doc and every HF
`repo` exists. Fix any `error:` lines (warnings are advisory). Then re-run
`check.mjs` — NEW should now be empty for anything you added.

### 5. Summarize and commit

Report what changed (models added/updated/removed/ignored). Commit only when the
user asks; develop on the session's designated branch.

## Notes

- The skill never auto-writes catalog entries — extracting repos/roles/defaults
  needs judgment from the prose. Use the scripts to find work and to validate;
  hand-build the entries with `reference.md`.
- `ignore.json` is the memory of "we looked at this doc and chose not to add
  it". Keep it accurate so `check.mjs` only surfaces genuinely new work.
- Override the upstream source with `UPSTREAM_REPO` / `UPSTREAM_REF` env vars
  (default `leejet/stable-diffusion.cpp@master`) if testing against a fork.
