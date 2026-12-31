import type { CatId } from '../../config/home.config';
import type { CatDefinition } from './types';

export type {
  CatBuildProfile,
  CatCoatTextures,
  CatDefinition,
  CatMaterialProfile,
} from './types';

const definitionCache = new Map<CatId, CatDefinition>();

/**
 * Dynamically loads a cat's procedural coat & build definition so /home/ only downloads
 * the active cat module until the user switches tabs.
 */
export async function loadCatDefinition(catId: CatId): Promise<CatDefinition> {
  const cached = definitionCache.get(catId);
  if (cached) return cached;

  let def: CatDefinition;
  if (catId === 'gilbert') {
    const mod = await import('./gilbert');
    def = mod.GILBERT_CAT_DEFINITION;
  } else if (catId === 'yumi') {
    const mod = await import('./yumi');
    def = mod.YUMI_CAT_DEFINITION;
  } else {
    const mod = await import('./candy');
    def = mod.CANDY_CAT_DEFINITION;
  }

  definitionCache.set(catId, def);
  return def;
}
