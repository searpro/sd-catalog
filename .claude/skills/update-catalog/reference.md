# Mapping a stable-diffusion.cpp doc to catalog entries

Each upstream `docs/<name>.md` describes one model family. Translate it into one
or more `CatalogModel` objects in `catalog.json`. The shape is defined in
`types.ts` / `catalog.schema.json` at the repo root.

## Where the fields come from

A doc has two sections you mine:

1. **"Download weights"** — bullet list of HuggingFace URLs, one per component
   (diffusion model / checkpoint, VAE, CLIP/T5/LLM text encoders). This drives
   `components`.
2. **"Run"** — example `sd-cli` commands. The flags drive `loadMode`, `edit`,
   `extraArgs`, and `defaults`.

### Top-level fields

| field       | how to derive |
| ----------- | ------------- |
| `id`        | kebab-case slug. One entry **per variant** the doc covers (dev/schnell/turbo/base, or size variants like 4B/9B). Follow existing ids (`flux1-dev`, `flux2-klein-4b`, `z-image-turbo`). |
| `name`      | Human name from the doc heading / model title. |
| `description` | One short sentence, existing style: `"<Model>. Diffusion + <VAE> + <text encoder>."` |
| `loadMode`  | Example command uses `--diffusion-model` → `"diffusion-model"`. Uses `-m`/`--model` (a single all-in-one checkpoint) → `"model"`. |
| `edit`      | `true` if the model edits images — doc is a `*_edit`/`kontext` page, or commands use a reference-image flag (`-r`, `--ref-image`). Omit otherwise. |
| `extraArgs` | Required non-default flags from the example command, as a flat string array, e.g. `["--flow-shift", "3"]`, `["--qwen-image-zero-cond-t"]`. Do **not** include `-p`, `-H`, `-W`, `--cfg-scale`, `--steps`, `--sampling-method`, `--clip-on-cpu`, paths, or convert/LoRA-only flags. |
| `reference` | `https://github.com/leejet/stable-diffusion.cpp/blob/master/docs/<name>.md` |
| `defaults`  | Only values the doc actually recommends, read from the example command: `steps` (`--steps`), `cfg_scale` (`--cfg-scale`), `sampler` (`--sampling-method`), `width`/`height` (`-W`/`-H`, only when the doc recommends a non-default size such as 1024). Omit anything not stated. |

### components

One entry per downloadable weight in "Download weights".

**role / bundleType:**

| weight in the doc                                   | `role`        | `bundleType` |
| --------------------------------------------------- | ------------- | ------------ |
| main diffusion model / full checkpoint              | `checkpoint`  | `checkpoint` |
| VAE / autoencoder (`ae`)                             | `vae`         | `vae`        |
| CLIP-L                                               | `clip_l`      | `clip`       |
| CLIP-G                                               | `clip_g`      | `clip`       |
| T5-XXL                                               | `t5xxl`       | `clip`       |
| any LLM text encoder (Qwen, Mistral, GPT-OSS, Ministral, Ovis, …) | `llm` | `clip`       |
| mmproj / vision projector (for GGUF VL encoders)    | `llm_vision`  | `clip`       |

**other component fields:**

- `label` — short human label: `"Diffusion model"`, `"VAE (ae)"`, `"CLIP-L"`,
  `"T5-XXL"`, `"<Name> text encoder"`, `"mmproj (only with GGUF text encoder)"`.
- `required` — `true` unless the doc marks the file optional (e.g. an optional
  fp16-fix VAE, or an mmproj only needed with a GGUF encoder).
- `quantizable` — `true` when the component has a GGUF source offering multiple
  quant files (the `-GGUF` repos, and the diffusion model / LLM encoders). VAEs
  and fixed-precision CLIP/T5 single files are `false`.
- `sources` — one key per available format (`safetensors`, `gguf`), each:
  - `repo` — HuggingFace `"owner/name"` parsed from the URL.
  - `path` — sub-folder when the file lives under one (e.g.
    `"split_files/diffusion_models"`, `"text_encoders"`). Omit if at repo root.
  - `match` — case-insensitive filename substring, only when the repo holds
    several files and you must disambiguate (`"ae"`, `"clip_l"`, `"t5xxl"`,
    `"turbo"`, `"2509"`, a filename stem). Omit when the repo/path is unambiguous.

### Reuse the shared HF sources

These recur across models — reuse the exact same `{repo, match}` the catalog
already uses (originally TS consts, now inlined):

- FLUX.1 VAE → `{ "repo": "black-forest-labs/FLUX.1-dev", "match": "ae" }`
  (some models use the schnell AE: `black-forest-labs/FLUX.1-schnell`, `match: "ae"`).
- FLUX.2 VAE → `{ "repo": "black-forest-labs/FLUX.2-dev", "match": "ae" }`
- FLUX text encoders → `comfyanonymous/flux_text_encoders` with `match: "clip_l"` / `"t5xxl"`.

Check how an existing similar model is encoded and stay consistent.

## Scope — what NOT to add

Skip and record in `ignore.json` (with a reason):

- **Non-model docs** — build/backend/lora/quantization/performance/etc.
- **Out-of-scope models** — video (`wan`, `ltx2`), reference-image-only or
  unconditional-diffusion models (`pid`, `ideogram4`), upscalers (`esrgan`),
  id/style features (`photo_maker`, `pulid`, `taesd`).

The generation pipeline is **txt2img** (plus image-edit models that take a
reference image at generation, like Kontext / Qwen-Image-Edit).

## One doc → multiple entries

Common. Examples already in the catalog:
`sd.md` → `sd1.5`, `sd2.1`, `sdxl-base`, `sdxl-turbo`;
`sd3.md` → `sd3-medium`, `sd3.5-large`;
`flux2.md` → `flux2-dev`, `flux2-klein-4b`, `flux2-klein-9b`;
`ernie_image.md` → `ernie-image`, `ernie-image-turbo`;
`qwen_image_edit.md` → `qwen-image-edit`, `-2509`, `-2511`;
`z_image.md` → `z-image`, `z-image-turbo`.

## Ordering

Keep `catalog.json` grouped by family in the existing order (classic full
checkpoints first, then FLUX.1, FLUX.2, Chroma, Lens, Qwen-Image, edit models,
LongCat/Ovis/Anima/ERNIE/Boogu, Z-Image). Insert new entries next to their family.
