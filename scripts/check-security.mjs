import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd(), 'apps/web');
const FORBIDDEN_IN_CLIENT = [
  /SUPABASE_SERVICE_ROLE_KEY/,
  /@\/lib\/supabase\/admin/,
  /['"`]\.\.?\/.*supabase\/admin['"`]/,
  /@\/lib\/env\.server/,
];

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    if (
      entry === 'node_modules' ||
      entry === '.next' ||
      entry === 'playwright-report' ||
      entry === 'test-results'
    ) {
      continue;
    }
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, files);
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

const files = walk(ROOT);
const violations = [];

for (const file of files) {
  const content = readFileSync(file, 'utf8');
  const firstNonEmpty = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !l.startsWith('//'));

  const isClientFile =
    firstNonEmpty === "'use client';" ||
    firstNonEmpty === '"use client";' ||
    firstNonEmpty === "'use client'" ||
    firstNonEmpty === '"use client"';
  if (!isClientFile) continue;

  for (const pattern of FORBIDDEN_IN_CLIENT) {
    if (pattern.test(content)) {
      violations.push(
        `${path.relative(process.cwd(), file)} matches forbidden client pattern ${pattern}`,
      );
    }
  }
}

if (violations.length > 0) {
  console.error('[security:check] Client bundle security violations detected:');
  for (const v of violations) console.error('  - ' + v);
  process.exit(1);
}

console.log(`[security:check] Passed (${files.length} files scanned).`);
