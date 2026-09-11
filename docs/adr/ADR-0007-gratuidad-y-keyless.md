# ADR-0007 — Ley de gratuidad total y keyless

| Campo | Valor |
|---|---|
| **Estado** | Aceptado (Ley suprema) |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam |
| **Enmienda** | — (ley fundacional) |

## Contexto

El usuario estableció como requisito innegociable que SystemEpsilon sea **totalmente gratuito y keyless**, y que **OpenCode sea la única superficie que use APIs de pago** (si alguna vez se configura una). El sistema no debe almacenar claves de proveedores de modelos.

## Decisión

1. Epsilon **no almacena ni solicita** claves de proveedores de IA.
2. Todo acceso a modelos se realiza **a través de OpenCode** (servidor/CLI), que gestiona credenciales y conexiones.
3. Los proveedores de pago, si se usan, se configuran **dentro de OpenCode**; Epsilon los desconoce y solo referencia `provider/model` como identificadores.
4. Modelos locales (Ollama) son válidos por ser keyless.
5. Hades corre en **modo keyless/heurístico** o con modelo local; sin VLM de pago.
6. La única credencial admisible es la contraseña **local** del servidor OpenCode (`OPENCODE_SERVER_PASSWORD`), que no es una clave de proveedor ni tiene coste.

## Consecuencias

- ✅ Cumple el requisito económico del usuario (coste marginal cero).
- ✅ Menor superficie de riesgo: Epsilon no custodia secretos.
- ✅ Alineado con la arquitectura de Hades ("CLI preferido, tier gratis permitido").
- ⚠️ La cuota/tier depende de OpenCode; Epsilon no puede mitigarla salvo con más proveedores configurados en OpenCode.
- ⚠️ El adaptador del Arquitecto debe hablar con OpenCode (no con un proveedor directo que exija key).

## Enmiendas a decisiones previas

- Revisa la elección previa de "adaptador LLM directo" para el Arquitecto: **directo significa directo al servidor local de OpenCode**, no a un proveedor con credencial propia. Ver [ADR-0010](ADR-0010-arquitecto-via-opencode.md).

## Cumplimiento

Ver [CONSTITUCIÓN](../CONSTITUCION.md) Ley 1; escaneo de secretos en CI; esquema de config sin campos de key.

---
[← ADR-0006](ADR-0006-swarm-multimodelo.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0008-transporte-opencode-servidor.md)
