import assert from "node:assert/strict";
import { test } from "node:test";
import { containersReady, isLiveHeartbeat } from "../lib/local-service-status.mjs";

test("worker presence requires a fresh valid heartbeat and a live process", () => {
  const now = Date.parse("2026-11-27T16:00:00Z");
  const heartbeat = { schema_version: 1, pid: 123, heartbeat_at: new Date(now).toISOString() };
  assert.equal(
    isLiveHeartbeat(heartbeat, now, () => true),
    true,
  );
  assert.equal(
    isLiveHeartbeat(heartbeat, now, () => false),
    false,
  );
  assert.equal(
    isLiveHeartbeat(heartbeat, now + 20_001, () => true),
    false,
  );
  assert.equal(
    isLiveHeartbeat(heartbeat, now - 5_001, () => true),
    false,
  );
  for (const invalid of [
    null,
    {},
    { ...heartbeat, pid: 0 },
    { ...heartbeat, schema_version: 2 },
    { ...heartbeat, heartbeat_at: "bad" },
  ])
    assert.equal(
      isLiveHeartbeat(invalid, now, () => true),
      false,
    );
});

test("Supabase requires every core service to be running and healthy", () => {
  const ready = { Running: true, Paused: false, Restarting: false, Health: { Status: "healthy" } };
  const states = [ready, ready, { Running: true }, ready, ready];
  const encode = (values) => values.map((state) => JSON.stringify(state)).join("\n");
  assert.equal(containersReady(encode(states)), true);
  for (const changed of [
    { Running: false },
    { ...ready, Paused: true },
    { ...ready, Restarting: true },
    { ...ready, Health: { Status: "starting" } },
    { ...ready, Health: { Status: "unhealthy" } },
  ])
    assert.equal(containersReady(encode([changed, ...states.slice(1)])), false);
  assert.equal(containersReady(encode(states.slice(1))), false);
  assert.equal(containersReady("invalid"), false);
});
