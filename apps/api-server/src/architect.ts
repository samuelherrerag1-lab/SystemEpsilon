import type { ArchitectChunk, ArchitectLlmPort, ArchitectTurnInput } from '@epsilon/opencode';

export interface DeterministicReply {
  content: string;
  specCandidate: boolean;
}

/**
 * Entrevistador determinista usado cuando OpenCode no está disponible.
 * Mantiene la separación de planos y permite operar sin modelo (honestidad técnica, Ley 8).
 */
export function deterministicReply(message: string): DeterministicReply {
  const wantsSpec = /\b(spec|especificación|listo|genera el plan)\b/i.test(message);
  if (wantsSpec) {
    return {
      specCandidate: true,
      content: [
        'Especificación propuesta:',
        '```spec',
        `# ${message.slice(0, 60)}`,
        '## Problema',
        message,
        '## Criterios de aceptación',
        '- El flujo principal debe completarse y producir un entregable verificable.',
        '## Edge cases',
        '- Entradas vacías o inválidas.',
        '## Fuera de alcance',
        '- (por definir)',
        '```',
        '',
        'Revisa y solicita el plan cuando esté listo. _(generado en modo determinista: OpenCode no disponible)_',
      ].join('\n'),
    };
  }
  return {
    specCandidate: false,
    content:
      'Para aterrizar el requerimiento: ¿qué criterio de aceptación verificable define "terminado"? ' +
      '¿Requiere persistencia? ¿Cuáles son los edge cases críticos?',
  };
}

export class FallbackArchitect implements ArchitectLlmPort {
  async *chatArchitectStream(input: ArchitectTurnInput): AsyncIterable<ArchitectChunk> {
    const reply = deterministicReply(input.message);
    yield { type: 'text', text: reply.content };
  }
}
