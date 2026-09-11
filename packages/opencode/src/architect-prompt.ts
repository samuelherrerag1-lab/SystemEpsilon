import type { ArchitectTurnInput } from './ports.js';

/**
 * Construye el prompt de un turno del Arquitecto. En el transporte de servidor
 * la sesión mantiene el historial; en CLI el historial se inyecta explícitamente.
 */
export function buildArchitectPrompt(input: ArchitectTurnInput, includeHistory: boolean): string {
  const parts: string[] = [];
  if (includeHistory && input.history && input.history.length > 0) {
    parts.push('## Conversación previa');
    for (const item of input.history) {
      parts.push(`${item.role === 'user' ? 'Usuario' : 'Arquitecto'}: ${item.content}`);
    }
    parts.push('');
  }
  parts.push('## Nuevo mensaje del usuario');
  parts.push(input.message);
  parts.push('');
  parts.push(
    'Responde como Staff Software Architect: haz 2-3 preguntas incisivas o, si el requerimiento ya está maduro, emite la spec en un bloque ```spec ... ```.',
  );
  return parts.join('\n');
}
