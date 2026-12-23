const bootstrappedDatabases = new WeakSet<D1Database>();

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(";")
    .map((stmt) =>
      stmt
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim(),
    )
    .filter(Boolean);
}

export async function ensureSchemaReady(db: D1Database, env?: Cloudflare.Env): Promise<void> {
  if (bootstrappedDatabases.has(db)) return;

  const testSql = (env as (Cloudflare.Env & { TEST_SCHEMA_SQL?: string }) | undefined)?.TEST_SCHEMA_SQL;
  if (testSql) {
    const statements = splitSqlStatements(testSql);
    if (statements.length > 0) {
      await db.batch(statements.map((sql) => db.prepare(sql)));
    }
  }
  bootstrappedDatabases.add(db);
}
