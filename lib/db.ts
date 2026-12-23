import pg from "pg";

// Matches docker-compose.yml, so it runs without any setup.
const connectionString =
  process.env.DATABASE_URL ?? "postgres://deals:deals@localhost:5433/deals";

// Without a timeout a request waits forever when the database is gone.
export const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });

// A connection that drops while idle is otherwise an uncaught exception. The pool
// opens a new one on the next query.
pool.on("error", (error) => console.error("Idle database connection lost:", error.message));

const CONNECTION_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "EHOSTUNREACH", "ETIMEDOUT", "ECONNRESET"]);

/**
 * What to tell someone when the database can't be reached, or null for any
 * other error. Names the host and port, never the password.
 */
export function unreachable(error: unknown, url = connectionString): string | null {
  const errors = error instanceof AggregateError ? [error, ...error.errors] : [error];
  const isConnection = errors.some((e) => {
    const { code, message } = (e ?? {}) as { code?: string; message?: string };
    return (code && CONNECTION_CODES.has(code)) || /timeout exceeded when trying to connect/i.test(message ?? "");
  });
  if (!isConnection) return null;
  return `Postgres is not reachable${where(url)}. Start it with: docker compose up -d`;
}

/**
 * " at host:port", or nothing. pg accepts URLs that new URL() refuses, and that
 * error would carry the whole URL, password included, into the log.
 */
function where(url: string): string {
  try {
    const { hostname, port } = new URL(url);
    return ` at ${hostname}:${port || 5432}`;
  } catch {
    return "";
  }
}
