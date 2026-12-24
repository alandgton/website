#!/usr/bin/env node
/**
 * Generates PBKDF2-SHA256 passphrase hash (compatible with Cloudflare Workers Web Crypto,
 * 100,000 iterations) and a random 32-byte HMAC session secret for `/api/tierlist/auth`.
 *
 * Usage:
 *   npm run tierlist:secrets             # interactive prompt, prints export instructions
 *   npm run tierlist:secrets -- --local  # writes gitignored `.dev.vars` directly
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const ITERATIONS = 100_000;
const KEY_LEN = 32;

function toBase64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function hashPassphrase(passphrase) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.pbkdf2Sync(passphrase, salt, ITERATIONS, KEY_LEN, 'sha256');
  return `pbkdf2:${ITERATIONS}:${toBase64Url(salt)}:${toBase64Url(derived)}`;
}

function promptHidden(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin });
      rl.once('line', (line) => {
        rl.close();
        resolve(line);
      });
      return;
    }

    process.stdout.write(question);
    const stdin = process.stdin;
    let value = '';
    let finished = false;

    const cleanup = () => {
      stdin.removeListener('data', onData);
      try {
        stdin.setRawMode(false);
      } catch {
        // ignore if already restored
      }
      stdin.pause();
    };

    const onData = (rawChunk) => {
      if (finished) return;
      // Strip ANSI escape sequences from multi-char pastes / arrow keys
      const chunk = String(rawChunk).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') {
          finished = true;
          cleanup();
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          finished = true;
          cleanup();
          process.stdout.write('\nAborted.\n');
          reject(new Error('Aborted'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) value = value.slice(0, -1);
        } else {
          value += ch;
        }
      }
    };

    try {
      stdin.setRawMode(true);
      stdin.resume();
      stdin.setEncoding('utf8');
      stdin.on('data', onData);
    } catch (err) {
      cleanup();
      reject(err);
    }
  });
}

async function main() {
  const writeLocal = process.argv.includes('--local');
  let passphrase;
  try {
    passphrase = (await promptHidden('Enter admin passphrase for Tier List Edit Mode: ')).trim();
  } catch {
    process.exit(1);
  }
  if (passphrase.length < 8) {
    console.error('Passphrase must be at least 8 characters.');
    process.exit(1);
  }

  if (process.stdin.isTTY) {
    let confirm;
    try {
      confirm = (await promptHidden('Confirm passphrase: ')).trim();
    } catch {
      process.exit(1);
    }
    if (confirm !== passphrase) {
      console.error('Passphrases did not match.');
      process.exit(1);
    }
  }

  const passHash = hashPassphrase(passphrase);
  const sessionSecret = crypto.randomBytes(32).toString('hex');

  if (writeLocal) {
    const devVarsPath = path.join(ROOT_DIR, '.dev.vars');
    const updates = new Map([
      ['TIERLIST_ADMIN_PASS_HASH', passHash],
      ['TIERLIST_SESSION_SECRET', sessionSecret],
    ]);
    let lines = [];
    if (fs.existsSync(devVarsPath)) {
      lines = fs.readFileSync(devVarsPath, 'utf8').split(/\r?\n/);
      // Preserve unrelated existing keys while replacing tierlist secret lines
      lines = lines.filter((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return true;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) return true;
        const key = trimmed.slice(0, eqIdx).trim();
        return !updates.has(key);
      });
      while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    } else {
      lines.push('# Local dev secrets for wrangler pages dev (gitignored)');
    }
    for (const [key, val] of updates.entries()) {
      lines.push(`${key}=${val}`);
    }
    lines.push('');
    fs.writeFileSync(devVarsPath, lines.join('\n'), { mode: 0o600 });
    console.log('Updated gitignored .dev.vars successfully.');
    return;
  }

  console.log('\nGenerated secrets (keep private — never commit to Git):\n');
  console.log(`TIERLIST_ADMIN_PASS_HASH=${passHash}`);
  console.log(`TIERLIST_SESSION_SECRET=${sessionSecret}`);
  console.log('\nSet these as encrypted Secrets in Cloudflare Dashboard -> Pages -> website -> Settings -> Variables and Secrets');
  console.log('Or via Wrangler CLI:');
  console.log('  npx wrangler pages secret put TIERLIST_ADMIN_PASS_HASH --project-name=website');
  console.log('  npx wrangler pages secret put TIERLIST_SESSION_SECRET --project-name=website\n');
}

main();
