import { pool, unreachable } from "../lib/db.ts";
import { migrate } from "../lib/migrate.ts";

try {
  const ran = await migrate(pool);
  console.log(ran.length ? `Migrations applied: ${ran.join(", ")}` : "Database is up to date.");
} catch (error) {
  console.error(unreachable(error) ?? error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
