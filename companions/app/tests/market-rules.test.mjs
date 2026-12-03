// Database rules for the Market (trades), checked on a plain local Postgres with a stand-in auth schema:
// only the two people (and their GMs) see a trade, set-aside stock cannot leave, and a trade moves
// everything in one go or nothing at all.
// Skipped unless YS_TEST_PG points at a throwaway Postgres server (never the live project), e.g.
//   YS_TEST_PG="postgres://postgres@127.0.0.1:5432/postgres" npm test
// A fresh database is made for each run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PG = process.env.YS_TEST_PG;
const skip = PG ? false : 'Set YS_TEST_PG to run';
const file = (p) => fileURLToPath(new URL(p, import.meta.url));
const psql = (url, args) => execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', url, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

test('Market trades move everything at once or nothing, in the database itself', { skip }, () => {
  const db = `ys_market_${Date.now()}`;
  psql(PG, ['-c', `create database ${db}`]);
  const url = PG.replace(/\/[^/?]*(\?|$)/, `/${db}$1`);
  try {
    psql(url, ['-f', file('./sql/stub-auth.sql')]);
    psql(url, ['-f', file('../supabase/schema.sql')]);
    psql(url, ['-f', file('../supabase/schema.sql')]); // safe to run twice
    const out = psql(url, ['-f', file('./sql/market-rules.sql')]);
    assert.match(out, /ALL MARKET RULES OK/);
  } finally {
    psql(PG, ['-c', `drop database if exists ${db} with (force)`]);
  }
});
