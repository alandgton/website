#!/usr/bin/env node
/**
 * Pulls live production D1 (`alanton-tierlist`) data into your local Wrangler SQLite D1
 * so `npm run dev:pages` mirrors production without committing any backup data to Git.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const LOCAL_WRANGLER = path.join(ROOT_DIR, 'node_modules', '.bin', 'wrangler');

const DB_NAME = 'alanton-tierlist';
const TEMP_SQL = path.join(ROOT_DIR, '.d1-pull.sql');

function runWrangler(args) {
  const bin = fs.existsSync(LOCAL_WRANGLER) ? LOCAL_WRANGLER : 'npx';
  const finalArgs = bin === LOCAL_WRANGLER ? args : ['wrangler', ...args];
  execFileSync(bin, finalArgs, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: { ...process.env, CI: 'true' },
  });
}

try {
  console.log(`1/3 Exporting remote D1 "${DB_NAME}" to gitignored .d1-pull.sql...`);
  runWrangler(['d1', 'export', DB_NAME, '--remote', '--output', TEMP_SQL]);

  if (!fs.existsSync(TEMP_SQL) || fs.statSync(TEMP_SQL).size === 0) {
    throw new Error('Remote D1 export produced an empty or missing SQL file; aborting local reset.');
  }

  console.log('2/3 Resetting local D1 tables and importing production snapshot...');
  runWrangler([
    'd1',
    'execute',
    DB_NAME,
    '--local',
    '--command',
    'DROP TABLE IF EXISTS tierlist_revisions; DROP TABLE IF EXISTS tierlist_state; DROP TABLE IF EXISTS d1_migrations;',
  ]);
  runWrangler(['d1', 'execute', DB_NAME, '--local', '--file', TEMP_SQL]);

  console.log('3/3 Verifying local D1 counts...');
  runWrangler([
    'd1',
    'execute',
    DB_NAME,
    '--local',
    '--command',
    'SELECT category, version, json_array_length(items_json) AS items, updated_at FROM tierlist_state ORDER BY category;',
  ]);
} finally {
  if (fs.existsSync(TEMP_SQL)) {
    fs.unlinkSync(TEMP_SQL);
  }
}
