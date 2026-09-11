/**
 * scripts/db-setup.ts — Prepara la base de datos `epsilon` (keyless, local).
 * No es destructivo: solo crea la base si no existe. No toca otras bases.
 */
import pg from 'pg';

async function main(): Promise<void> {
  const adminUrl = process.env.DATABASE_ADMIN_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/postgres';
  const dbName = process.env.EPSILON_DB_NAME ?? 'epsilon';
  const client = new pg.Client({ connectionString: adminUrl, connectionTimeoutMillis: 3000 });

  await client.connect();
  const { rows } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (rows.length === 0) {
    await client.query(`CREATE DATABASE "${dbName}"`);
    console.log(`✓ Base de datos "${dbName}" creada.`);
  } else {
    console.log(`✓ Base de datos "${dbName}" ya existe.`);
  }
  await client.end();
}

main().catch((err) => {
  console.error('✗ No se pudo preparar la base:', (err as Error).message);
  process.exitCode = 1;
});
