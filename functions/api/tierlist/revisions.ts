import type {
  TierListCategory,
  TierListRevision,
} from '../../../src/sites/gardenleave/tierlist/types';
import type { RankedItem, TierConfig } from '../../../src/sites/tiers/core/types';
import {
  isAuthenticatedRequest,
  isValidCategory,
  jsonResponse,
  normalizeStoredTierConfig,
  TierlistEnv,
  VALID_CATEGORIES,
} from './_shared';

interface RevisionRow {
  id: number;
  category: TierListCategory;
  version: number;
  tier_config_json: string;
  items_json: string;
  created_at: string;
}

export const onRequestGet: PagesFunction<TierlistEnv> = async ({ request, env }) => {
  if (!env.TIERLIST_DB) {
    return jsonResponse({ error: 'D1 database binding TIERLIST_DB is not configured.' }, 503);
  }

  const authenticated = await isAuthenticatedRequest(request, env);
  if (!authenticated) {
    return jsonResponse({ error: 'Unauthorized.' }, 401, {
      'Cache-Control': 'no-store',
    });
  }

  const url = new URL(request.url);
  const category = url.searchParams.get('category');
  if (!isValidCategory(category)) {
    return jsonResponse(
      { error: `Query parameter "category" must be one of: ${VALID_CATEGORIES.join(', ')}.` },
      400,
      { 'Cache-Control': 'no-store' }
    );
  }

  try {
    const result = await env.TIERLIST_DB.prepare(
      'SELECT id, category, version, tier_config_json, items_json, created_at FROM tierlist_revisions WHERE category = ? ORDER BY version DESC, id DESC LIMIT 25'
    )
      .bind(category)
      .all<RevisionRow>();

    const revisions: TierListRevision[] = [];
    for (const row of result.results ?? []) {
      try {
        revisions.push({
          id: row.id,
          category: row.category,
          version: row.version,
          tierConfig: normalizeStoredTierConfig(
            JSON.parse(row.tier_config_json) as TierConfig
          ),
          items: JSON.parse(row.items_json) as RankedItem[],
          createdAt: row.created_at,
        });
      } catch {
        // Skip malformed historical rows
      }
    }

    return jsonResponse({ revisions }, 200, { 'Cache-Control': 'no-store' });
  } catch (err) {
    console.error('[tierlist revisions GET] D1 error:', err);
    return jsonResponse({ error: 'Failed to load revisions.' }, 500, {
      'Cache-Control': 'no-store',
    });
  }
};
