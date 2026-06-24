# sd-catalog

The text-to-image model catalog for [`sd-api`](https://github.com/searpro/sd-api),
hosted as plain JSON.

This catalog was previously hardcoded in `sd-api` at `src/catalog/data.ts`.
It is externalized here so it can be updated (new models, new repos) without
shipping a new `sd-api` build.

## Files

| File                  | Purpose                                                              |
| --------------------- | ------------------------------------------------------------------- |
| `catalog.json`        | The catalog data: an array of `CatalogModel`.                       |
| `catalog.schema.json` | JSON Schema (draft 2020-12) describing the shape.                   |
| `types.ts`            | TypeScript types — the same shape `sd-api` used in-tree.            |

## Shape

`catalog.json` is a `CatalogModel[]` and is **structurally identical** to the
old `CATALOG` constant in `sd-api`. The original TypeScript used a few
authoring conveniences that JSON can't express, so they are inlined in the data:

- **`reference`** — was `` `${DOCS}/sd.md` `` template strings; now the fully
  expanded URLs (`https://github.com/leejet/stable-diffusion.cpp/blob/master/docs/sd.md`).
- **Shared source objects** — `FLUX1_AE`, `FLUX1_SCHNELL_AE`, `FLUX2_AE`,
  `FLUX_TEXT_ENCODERS` were shared consts; now expanded inline at each use site.

No field names, values, ordering, or model entries were changed — only
TypeScript-only constructs were resolved to their literal values.

## Consuming from sd-api

Replace the hardcoded `CATALOG` array with a load of this JSON. Two options:

**Bundle at build time** (simplest, offline-safe) — vendor `catalog.json` into
the `sd-api` build and import it:

```ts
import type { CatalogModel } from './catalog/types.js';
import catalog from './catalog/catalog.json' with { type: 'json' };

export const CATALOG = catalog as CatalogModel[];
```

**Fetch at runtime** (update without redeploying) — pull the raw file:

```ts
const url =
  'https://raw.githubusercontent.com/searpro/sd-catalog/main/catalog.json';
const CATALOG = (await (await fetch(url)).json()) as CatalogModel[];
```

A typical setup fetches at runtime with a bundled copy as a fallback.

## Validating

```bash
npx ajv-cli validate -s catalog.schema.json -d catalog.json --spec=draft2020
```
