import type { StreamEvent } from '@epsilon/contracts';
import type { EventLogPort } from './repository.js';

/** Event log en memoria (fallback). Mantiene la semántica de append + replay. */
export class MemoryEventLog implements EventLogPort {
  private readonly events = new Map<string, StreamEvent[]>();
  private readonly listeners = new Map<string, Set<(event: StreamEvent) => void>>();

  async append(event: Omit<StreamEvent, 'seq'> & { seq?: number }): Promise<StreamEvent> {
    const list = this.events.get(event.runId) ?? [];
    const seq = event.seq ?? list.length;
    const full: StreamEvent = { ...event, seq };
    list.push(full);
    this.events.set(event.runId, list);
    for (const listener of this.listeners.get(event.runId) ?? []) listener(full);
    return full;
  }

  async list(runId: string, sinceSeq = 0): Promise<StreamEvent[]> {
    return (this.events.get(runId) ?? []).filter((e) => e.seq >= sinceSeq);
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
