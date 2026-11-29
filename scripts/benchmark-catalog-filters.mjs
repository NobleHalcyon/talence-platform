import process from "node:process";

import pg from "pg";

const { Client } = pg;
const connectionString =
  process.env.SUPABASE_DB_URL ??
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const parsedDatabaseUrl = new URL(connectionString);
const localHosts = new Set(["127.0.0.1", "localhost", "::1"]);
if (!localHosts.has(parsedDatabaseUrl.hostname) && !process.argv.includes("--allow-nonlocal")) {
  throw new Error("Refusing a non-local benchmark without --allow-nonlocal.");
}

const maximumDurationMs = Number.parseInt(process.env.MAX_CATALOG_BENCHMARK_MS ?? "15000", 10);
if (!Number.isFinite(maximumDurationMs) || maximumDurationMs < 1_000) {
  throw new Error("MAX_CATALOG_BENCHMARK_MS must be an integer of at least 1000.");
}

const runId = `${Date.now()}`;
const root = (rule) => ({
  id: `benchmark-root-${runId}`,
  operator: "and",
  children: [rule],
});
const cases = [
  [
    "card type Creature",
    root({
      id: `benchmark-type-${runId}`,
      field: "cardType",
      comparator: "any",
      value: ["Creature"],
    }),
  ],
  [
    "subtype Human",
    root({
      id: `benchmark-subtype-${runId}`,
      field: "subtype",
      comparator: "any",
      value: ["Human"],
    }),
  ],
  [
    "mana value 0-5",
    root({
      id: `benchmark-mana-${runId}`,
      field: "manaValue",
      comparator: "between",
      value: { min: 0, max: 5 },
    }),
  ],
  [
    "rules contains draw",
    root({
      id: `benchmark-rules-${runId}`,
      field: "rulesText",
      comparator: "contains",
      value: "draw",
    }),
  ],
  [
    "legal Commander",
    root({
      id: `benchmark-legality-${runId}`,
      field: "legality",
      comparator: "is",
      value: { state: "legal", formats: ["commander"] },
    }),
  ],
];

async function canonicalCounts(client) {
  const result = await client.query(`select
    (select count(*)::text from public.catalog_cards) as catalog_cards,
    (select count(*)::text from public.catalog_printings) as catalog_printings,
    (select count(*)::text from public.catalog_faces) as catalog_faces,
    (select count(*)::text from public.catalog_sets) as catalog_sets,
    (select count(*)::text from auth.users) as auth_users,
    (select count(*)::text from public.inventory_balances) as inventory_balances,
    (select count(*)::text from public.inventory_transactions) as inventory_transactions`);
  return result.rows[0];
}

const client = new Client({ connectionString });
await client.connect();
try {
  const userResult = await client.query(`select membership.user_id
    from public.workspace_memberships as membership
    where membership.status = 'active'
    order by membership.created_at, membership.user_id
    limit 1`);
  const userId = userResult.rows[0]?.user_id;
  if (!userId) throw new Error("No admitted workspace member is available for the benchmark.");

  const before = await canonicalCounts(client);
  const measurements = [];
  for (const pass of ["cold-count", "cached-count"]) {
    for (const [name, filter] of cases) {
      await client.query("begin");
      try {
        await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
        await client.query("set local role authenticated");
        await client.query("set local statement_timeout = '30s'");
        const startedAt = performance.now();
        const result = await client.query(
          "select public.catalog_filter_search(p_filters => $1::jsonb, p_limit => 40) as payload",
          [JSON.stringify(filter)],
        );
        const durationMs = Math.round(performance.now() - startedAt);
        measurements.push({
          pass,
          name,
          duration_ms: durationMs,
          total_count: result.rows[0].payload.total_count,
          returned: result.rows[0].payload.result_count,
        });
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  }

  const after = await canonicalCounts(client);
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    throw new Error(`Canonical row counts changed: ${JSON.stringify({ before, after })}`);
  }
  console.table(measurements);
  console.log(`Canonical row counts unchanged: ${JSON.stringify(after)}`);

  const slow = measurements.filter(({ duration_ms }) => duration_ms > maximumDurationMs);
  if (slow.length > 0) {
    throw new Error(
      `Catalog benchmark exceeded ${maximumDurationMs} ms: ${slow
        .map(({ pass, name, duration_ms }) => `${pass}/${name}=${duration_ms}`)
        .join(", ")}`,
    );
  }
} finally {
  await client.end();
}
