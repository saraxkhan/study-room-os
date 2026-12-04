import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
const outFile = path.resolve(process.cwd(), 'supabase/ALL_MIGRATIONS.sql');

const files = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const header = `-- ============================================================================
-- Study Room OS: Consolidated Database Migration for Fresh Supabase Project
-- Auto-generated from supabase/migrations/*.sql
-- ============================================================================
`;

const body = files
  .map((file, idx) => {
    const sql = readFileSync(path.join(migrationsDir, file), 'utf8').trim();
    return `-- ============================================================================
-- ${idx + 1}. Source: supabase/migrations/${file}
-- ============================================================================

${sql}
`;
  })
  .join('\n');

writeFileSync(outFile, `${header}\n${body}`, 'utf8');
console.log(`Generated ${path.relative(process.cwd(), outFile)} from ${files.length} migrations.`);
