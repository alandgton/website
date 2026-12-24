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
  return new Promise((resolve) => {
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
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let value = '';
    const onData = (ch) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(value);
      } else if (ch === '\u0003') {
        stdin.setRawMode(false);
        process.stdout.write('\nAborted.\n');
        process.exit(1);
      } else if (ch === '\u007f' || ch === '\b') {
        if (value.length > 0) value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  const writeLocal = process.argv.includes('--local');
  const passphrase = (await promptHidden('Enter admin passphrase for Tier List Edit Mode: ')).trim();
  if (passphrase.length < 8) {
    console.error('Passphrase must be at least 8 characters.');
    process.exit(1);
  }

  if (process.stdin.isTTY) {
    const confirm = (await promptHidden('Confirm passphrase: ')).trim();
    if (confirm !== passphrase) {
      console.error('Passphrases did not match.');
      process.exit(1);
    }
  }

  const passHash = hashPassphrase(passphrase);
  const sessionSecret = crypto.randomBytes(32).toString('hex');

  if (writeLocal) {
    const devVarsPath = path.resolve(process.cwd(), '.dev.vars');
    const content = [
      '# Local dev secrets for wrangler pages dev (gitignored)',
      `TIERLIST_ADMIN_PASS_HASH=${passHash}`,
      `TIERLIST_SESSION_SECRET=${sessionSecret}`,
      '',
    ].join('\n');
    fs.writeFileSync(devVarsPath, content, { mode: 0o600 });
    console.log('Wrote gitignored .dev.vars successfully.');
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
