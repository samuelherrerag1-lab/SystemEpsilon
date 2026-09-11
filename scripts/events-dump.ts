/**
 * scripts/events-dump.ts — Vuelca los eventos de un run desde Postgres.
 * Uso: tsx scripts/events-dump.ts <runId>
 */
import pg from 'pg';

async function main(): Promise<void> {
  const runId = process.argv[2];
  if (!runId) throw new Error('Falta runId');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/epsilon' });
  const { rows } = await pool.query<{ seq: string; type: string; payload: Record<string, unknown> }>(
    'SELECT seq, type, payload FROM stream_events WHERE run_id = $1 ORDER BY seq ASC',
    [runId],
  );
  for (const r of rows) {
    const p = r.payload as { text?: string; tool?: { title?: string }; file?: { path?: string }; error?: unknown };
    console.log(`${r.seq} [${r.type}] ${p.text ?? p.tool?.title ?? p.file?.path ?? ''}`.slice(0, 260));
  }
  console.log(`— ${rows.length} eventos`);
  await pool.end();
}

main().catch((e) => {
  console.error('✗', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
