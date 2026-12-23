import pg from "pg";

// Matches docker-compose.yml, so it runs without any setup.
const connectionString =
  process.env.DATABASE_URL ?? "postgres://deals:deals@localhost:5433/deals";

export const pool = new pg.Pool({ connectionString });

/** What to tell someone when the database can't be reached. */
export function unreachable(_error: unknown, _url = connectionString): string | null {
  return null;
}
