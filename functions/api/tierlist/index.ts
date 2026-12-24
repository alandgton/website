import type {
  SaveTierListRequest,
  TierListApiResponse,
  TierListCategory,
  TierListCategoryData,
} from '../../../src/sites/gardenleave/tierlist/types';
import type { RankedItem, TierConfig } from '../../../src/sites/tiers/core/types';
import {
  defaultCategoryData,
  isAuthenticatedRequest,
  isValidCategory,
  jsonResponse,
  normalizeStoredTierConfig,
  readBoundedJson,
  TierlistEnv,
  VALID_CATEGORIES,
  validateItems,
  validateTierConfig,
  verifySameOrigin,
} from './_shared';

interface StateRow {
  category: TierListCategory;
  tier_config_json: string;
  items_json: string;
  version: number;
  updated_at: string;
}

export const onRequestGet: PagesFunction<TierlistEnv> = async ({ request, env }) => {
  if (!env.TIERLIST_DB) {
    return jsonResponse({ error: 'D1 database binding TIERLIST_DB is not configured.' }, 503);
  }

  const authenticated = await isAuthenticatedRequest(request, env);

  try {
    const result = await env.TIERLIST_DB.prepare(
      'SELECT category, tier_config_json, items_json, version, updated_at FROM tierlist_state'
    ).all<StateRow>();

    const categories: Record<TierListCategory, TierListCategoryData> = {
      cities: defaultCategoryData('cities'),
      countries: defaultCategoryData('countries'),
      experiences: defaultCategoryData('experiences'),
    };

    for (const row of result.results ?? []) {
      if (!isValidCategory(row.category)) continue;
      try {
        const tierConfig = normalizeStoredTierConfig(
          JSON.parse(row.tier_config_json) as TierConfig
        );
        const items = JSON.parse(row.items_json) as RankedItem[];
        categories[row.category] = {
          category: row.category,
          tierConfig,
          items: Array.isArray(items) ? items : [],
          version: Number(row.version) || 1,
          updatedAt: row.updated_at || '',
        };
      } catch {
        // Keep empty default if a stored JSON row is somehow malformed
      }
    }

    const payload: TierListApiResponse = { categories, authenticated };
    const cacheHeader = authenticated
      ? 'no-store'
      : 'public, max-age=30, stale-while-revalidate=300';

    return jsonResponse(payload, 200, {
      'Cache-Control': cacheHeader,
      Vary: 'Cookie',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database read failed.';
    return jsonResponse({ error: message }, 500, { 'Cache-Control': 'no-store' });
  }
};

export const onRequestPut: PagesFunction<TierlistEnv> = async ({ request, env }) => {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: 'Cross-origin requests are not allowed.' }, 403);
  }

  if (!env.TIERLIST_DB) {
    return jsonResponse({ error: 'D1 database binding TIERLIST_DB is not configured.' }, 503);
  }

  const authenticated = await isAuthenticatedRequest(request, env);
  if (!authenticated) {
    return jsonResponse(
      { error: 'Unauthorized. Unlock Edit Mode before saving.' },
      401,
      { 'Cache-Control': 'no-store' }
    );
  }

  const parsed = await readBoundedJson<Partial<SaveTierListRequest>>(request);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, parsed.status);
  }

  const { category, expectedVersion, tierConfig: rawConfig, items: rawItems } = parsed.data;

  if (!isValidCategory(category)) {
    return jsonResponse(
      { error: `Invalid category. Must be one of: ${VALID_CATEGORIES.join(', ')}.` },
      400
    );
  }

  if (
    typeof expectedVersion !== 'number' ||
    !Number.isInteger(expectedVersion) ||
    expectedVersion < 0
  ) {
    return jsonResponse({ error: 'expectedVersion must be a non-negative integer.' }, 400);
  }

  const configCheck = validateTierConfig(rawConfig);
  if (!configCheck.ok) {
    return jsonResponse({ error: configCheck.error }, 400);
  }

  const itemsCheck = validateItems(rawItems);
  if (!itemsCheck.ok) {
    return jsonResponse({ error: itemsCheck.error }, 400);
  }

  const now = new Date().toISOString();
  const cfgJson = JSON.stringify(configCheck.value);
  const itemsJson = JSON.stringify(itemsCheck.value);

  try {
    const existing = await env.TIERLIST_DB.prepare(
      'SELECT version FROM tierlist_state WHERE category = ?'
    )
      .bind(category)
      .first<{ version: number }>();

    if (!existing) {
      if (expectedVersion !== 0) {
        return jsonResponse(
          { error: 'Category version mismatch. Refresh and try again.', currentVersion: 0 },
          409
        );
      }

      const nextVersion = 1;
      await env.TIERLIST_DB.batch([
        env.TIERLIST_DB.prepare(
          'INSERT INTO tierlist_state (category, tier_config_json, items_json, version, updated_at) VALUES (?, ?, ?, ?, ?)'
        ).bind(category, cfgJson, itemsJson, nextVersion, now),
        env.TIERLIST_DB.prepare(
          'INSERT INTO tierlist_revisions (category, version, tier_config_json, items_json, created_at) VALUES (?, ?, ?, ?, ?)'
        ).bind(category, nextVersion, cfgJson, itemsJson, now),
      ]);

      return jsonResponse(
        { ok: true, category, version: nextVersion, updatedAt: now },
        200,
        { 'Cache-Control': 'no-store' }
      );
    }

    if (existing.version !== expectedVersion) {
      return jsonResponse(
        {
          error:
            'This list was updated in another tab or device. Reload the latest version before saving.',
          currentVersion: existing.version,
        },
        409,
        { 'Cache-Control': 'no-store' }
      );
    }

    const nextVersion = existing.version + 1;
    const [updateRes] = await env.TIERLIST_DB.batch([
      env.TIERLIST_DB.prepare(
        'UPDATE tierlist_state SET tier_config_json = ?, items_json = ?, version = ?, updated_at = ? WHERE category = ? AND version = ?'
      ).bind(cfgJson, itemsJson, nextVersion, now, category, expectedVersion),
      env.TIERLIST_DB.prepare(
        'INSERT INTO tierlist_revisions (category, version, tier_config_json, items_json, created_at) VALUES (?, ?, ?, ?, ?)'
      ).bind(category, nextVersion, cfgJson, itemsJson, now),
    ]);

    if (!updateRes.meta || updateRes.meta.changes !== 1) {
      return jsonResponse(
        { error: 'Concurrent edit detected. Reload and try again.' },
        409,
        { 'Cache-Control': 'no-store' }
      );
    }

    return jsonResponse(
      { ok: true, category, version: nextVersion, updatedAt: now },
      200,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save tierlist.';
    return jsonResponse({ error: message }, 500, { 'Cache-Control': 'no-store' });
  }
};
