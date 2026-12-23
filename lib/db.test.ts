import { test } from "node:test";
import pg from "pg";
import assert from "node:assert/strict";
import { pool, unreachable } from "./db.ts";

test("a database that isn't running is explained in one line", async () => {
  const down = new pg.Pool({ connectionString: "postgres://deals:deals@localhost:5999/deals" });
  const error = await down.query("select 1").catch((e: unknown) => e);
  await down.end();
  assert.equal(
    unreachable(error, "postgres://deals:secret@localhost:5999/deals"),
    "Postgres is not reachable at localhost:5999. Start it with: docker compose up -d",
  );
});

test("a database address that can't be read is left out, password and all", async () => {
  const error = Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
  assert.equal(
    unreachable(error, "postgres://deals:se cret@/deals?host=/var/run/postgresql"),
    "Postgres is not reachable. Start it with: docker compose up -d",
  );
});

test("other errors are not called a connection problem", () => {
  assert.equal(unreachable(new Error('relation "registrations" does not exist')), null);
});

test("the pool gives up instead of waiting forever", () => {
  assert.ok(pool.options.connectionTimeoutMillis! > 0);
});
