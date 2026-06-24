/**
 * Type definitions for the sd-api catalog (catalog.json).
 *
 * This is the canonical shape of the externalized catalog. It is copied from
 * sd-api `src/catalog/types.ts` so consumers can import the data with the same
 * types it had when it lived in-tree.
 *
 * NOTE: `ClipRole` originally came from sd-api `src/models/bundle.js`. It is
 * inlined here (as the union of the CLIP/text-encoder roles used in the data)
 * so this file is self-contained. Keep it in sync if sd-api adds new roles.
 */

/** Weight file formats users can choose between. */
export type Format = 'safetensors' | 'gguf';

/** CLIP / text-encoder roles (inlined from sd-api models/bundle). */
export type ClipRole = 'clip_g' | 'clip_l' | 't5xxl' | 'llm' | 'llm_vision';

/** A component role within a catalog model. Maps to a bundle component. */
export type CatalogRole = 'checkpoint' | 'vae' | ClipRole;

/** Where a component's files live on HuggingFace, per format. */
export interface CatalogSource {
  /** HuggingFace repo id, "owner/name". */
  repo: string;
  /** Optional sub-folder within the repo (e.g. "split_files/diffusion_models"). */
  path?: string;
  /**
   * Optional case-insensitive substring the filename must contain. Used to
   * disambiguate when a repo holds several unrelated files (e.g. "ae" to pick
   * the VAE, "clip_l" to pick the CLIP-L encoder).
   */
  match?: string;
}

export interface CatalogComponent {
  role: CatalogRole;
  /** Bundle sub-directory the downloaded file goes into. */
  bundleType: 'checkpoint' | 'vae' | 'clip';
  label: string;
  required: boolean;
  /** Whether this component offers multiple quantizations to choose from. */
  quantizable: boolean;
  sources: Partial<Record<Format, CatalogSource>>;
}

export interface CatalogModel {
  id: string;
  name: string;
  description?: string;
  /** How sd-cli loads the checkpoint. */
  loadMode: 'model' | 'diffusion-model';
  /** Image-edit model: expects one or more reference images at generation. */
  edit?: boolean;
  /** Extra raw sd-cli flags written to the bundle manifest on install. */
  extraArgs?: string[];
  /** Link to the upstream documentation page. */
  reference?: string;
  defaults?: {
    steps?: number;
    cfg_scale?: number;
    width?: number;
    height?: number;
    sampler?: string;
    negative_prompt?: string;
  };
  components: CatalogComponent[];
}
