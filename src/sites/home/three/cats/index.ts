import type { CatId } from '../../config/home.config';
import { CANDY_CAT_DEFINITION } from './candy';
import { GILBERT_CAT_DEFINITION } from './gilbert';
import type { CatDefinition } from './types';

export type {
  CatBuildProfile,
  CatCoatTextures,
  CatDefinition,
  CatMaterialProfile,
} from './types';

export const CAT_REGISTRY: Record<CatId, CatDefinition> = {
  candy: CANDY_CAT_DEFINITION,
  gilbert: GILBERT_CAT_DEFINITION,
};

export function getCatDefinition(catId: CatId): CatDefinition {
  return CAT_REGISTRY[catId] ?? CANDY_CAT_DEFINITION;
}
