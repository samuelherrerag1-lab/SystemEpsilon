import type { StreamEvent } from '@epsilon/contracts';
import type pg from 'pg';
import type { EventLogPort } from './repository.js';

/**
 * Event log persistente (Postgres). `seq` lo asigna la secuencia `stream_events_seq`,
 * garantizando monotonía y reanudación por Last-Event-ID (ADR-0015).
 */
export class PostgresEventLog implements EventLogPort {
  private readonly listeners = new Map<string, Set<(event: StreamEvent) => void>>();

  constructor(private readonly pool: pg.Pool) {}

  async append(event: Omit<StreamEvent, 'seq'> & { seq?: number }): Promise<StreamEvent> {
    const payload = JSON.stringify({ ...event, seq: undefined });
    const { rows } = await this.pool.query<{ seq: string }>(
      'INSERT INTO stream_events (run_id, type, payload) VALUES ($1, $2, $3) RETURNING seq',
      [event.runId, event.type, payload],
    );
    const seq = Number(rows[0]?.seq ?? 0);
    const full: StreamEvent = { ...event, seq };
    for (const listener of this.listeners.get(event.runId) ?? []) listener(full);
    return full;
  }

  async list(runId: string, sinceSeq = 0): Promise<StreamEvent[]> {
    const { rows } = await this.pool.query<{ seq: string; payload: Record<string, unknown> }>(
      'SELECT seq, payload FROM stream_events WHERE run_id = $1 AND seq >= $2 ORDER BY seq ASC',
      [runId, sinceSeq],
    );
    return rows.map((r) => ({ ...(r.payload as unknown as StreamEvent), seq: Number(r.seq) }));
  }

  subscribe(runId: string, listener: (event: StreamEvent) => void): () => void {
    let set = this.listeners.get(runId);
    if (!set) {
      set = new Set();
      this.listeners.set(runId, set);
    }
    set.add(listener);
    return () => set?.delete(listener);
  }
}
