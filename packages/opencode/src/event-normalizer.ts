import type { StreamEvent } from '@epsilon/contracts';

/**
 * Normaliza eventos crudos de OpenCode (`--format json` o eventos del servidor)
 * a un StreamEvent estable (docs/02 §5, docs/14 §7).
 */

interface RawEvent {
  type?: string;
  part?: {
    type?: string;
    text?: string;
    tool?: string;
    state?: { title?: string; status?: string; input?: unknown };
  };
  properties?: {
    type?: string;
    permissionID?: string;
    title?: string;
    diff?: string;
    path?: string;
  };
  error?: {
    name?: string;
    message?: string;
    data?: { message?: string };
  };
}

export function normalizeEvent(raw: unknown, runId: string, seq: number): StreamEvent | null {
  const evt = (raw ?? {}) as RawEvent;
  const type = evt.type ?? evt.part?.type;
  const at = new Date().toISOString();
  const base = { runId, seq, at };

  switch (type) {
    case 'text':
      return { ...base, type: 'text', text: evt.part?.text ?? '' };
    case 'reasoning':
      return { ...base, type: 'reasoning', text: evt.part?.text ?? '' };
    case 'tool':
      return {
        ...base,
        type: 'tool',
        tool: {
          name: evt.part?.tool ?? 'tool',
          title: evt.part?.state?.title,
          status: evt.part?.state?.status,
          input: evt.part?.state?.input,
        },
      };
    case 'step_start':
      return { ...base, type: 'step_start' };
    case 'step_finish':
      return { ...base, type: 'step_finish' };
    case 'file_edit':
      return { ...base, type: 'file_edit', file: { path: evt.properties?.path ?? '', diff: evt.properties?.diff } };
    case 'permission':
      return {
        ...base,
        type: 'permission',
        permission: {
          permissionId: evt.properties?.permissionID ?? '',
          title: evt.properties?.title,
        },
      };
    case 'error':
      return {
        ...base,
        type: 'error',
        text: evt.error?.data?.message ?? evt.error?.message ?? evt.error?.name ?? evt.part?.text ?? 'error',
      };
    case 'done':
      return { ...base, type: 'done' };
    default:
      return null;
  }
}
