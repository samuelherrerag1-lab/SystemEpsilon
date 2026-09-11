import type { StreamEvent } from '@epsilon/contracts';

/**
 * Event log append-only (ADR-0015). En memoria para F1; la persistencia real va a
 * stream_events (Postgres) manteniendo la misma interfaz.
 */
type Listener = (event: StreamEvent) => void;

export class EventLog {
  private readonly events = new Map<string, StreamEvent[]>();
  private readonly listeners = new Map<string, Set<Listener>>();

  append(event: Omit<StreamEvent, 'seq'> & { seq?: number }): StreamEvent {
    const list = this.events.get(event.runId) ?? [];
    const seq = event.seq ?? list.length;
    const full: StreamEvent = { ...event, seq };
    list.push(full);
    this.events.set(event.runId, list);
    for (const listener of this.listeners.get(event.runId) ?? []) listener(full);
    return full;
  }

  list(runId: string, sinceSeq = 0): StreamEvent[] {
    return (this.events.get(runId) ?? []).filter((e) => e.seq >= sinceSeq);
  }

  subscribe(runId: string, listener: Listener): () => void {
    let set = this.listeners.get(runId);
    if (!set) {
      set = new Set();
      this.listeners.set(runId, set);
    }
    set.add(listener);
    return () => set?.delete(listener);
  }
}

export const eventLog = new EventLog();
