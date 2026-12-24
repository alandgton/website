-- Garden Leave Tier List D1 Schema
-- Single source of truth for Cities, Countries, and Experiences tierlists.

CREATE TABLE IF NOT EXISTS tierlist_state (
  category TEXT PRIMARY KEY CHECK (category IN ('cities', 'countries', 'experiences')),
  tier_config_json TEXT NOT NULL,
  items_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tierlist_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL CHECK (category IN ('cities', 'countries', 'experiences')),
  version INTEGER NOT NULL,
  tier_config_json TEXT NOT NULL,
  items_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tierlist_revisions_category_version
  ON tierlist_revisions (category, version DESC);
