import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';
import { migrate } from './migrate.js';
import { MemoryEventLog } from './memory-event-log.js';
import { MemoryRepository } from './memory-repository.js';
import { PostgresEventLog } from './postgres-event-log.js';
import { PostgresRepository } from './postgres-repository.js';
import type { EpsilonRepository, EventLogPort } from './repository.js';

export * from './schema.js';
export * from './repository.js';
export { MemoryRepository } from './memory-repository.js';
export { PostgresRepository } from './postgres-repository.js';
export { MemoryEventLog } from './memory-event-log.js';
export { PostgresEventLog } from './postgres-event-log.js';
export { migrate } from './migrate.js';

export interface RepositoryHandle {
  repo: EpsilonRepository;
  events: EventLogPort;
  kind: 'postgres' | 'memory';
  close: () => Promise<void>;
}

/**
 * Crea el repositorio. Intenta Postgres (migra y verifica); si no está disponible,
 * cae a memoria y lo declara (keyless y honesto, Ley 1 / Ley 8).
 */
export async function createRepository(databaseUrl?: string): Promise<RepositoryHandle> {
  if (databaseUrl) {
    const pool = new pg.Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 2500 });
    try {
      await pool.query('SELECT 1');
      await migrate(pool);
      const db = drizzle(pool, { schema });
      return {
        repo: new PostgresRepository(db),
        events: new PostgresEventLog(pool),
        kind: 'postgres',
        close: () => pool.end(),
      };
    } catch (err) {
      console.warn(`[persistence] Postgres no disponible (${(err as Error).message}); se usa memoria.`);
      await pool.end().catch(() => undefined);
    }
  }
  return {
    repo: new MemoryRepository(),
    events: new MemoryEventLog(),
    kind: 'memory',
    close: async () => undefined,
  };
}
