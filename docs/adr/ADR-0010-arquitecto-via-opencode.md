# ADR-0010 — Arquitecto vía OpenCode (keyless), no adaptador con clave propia

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode |

## Contexto

En la primera ronda se eligió un "adaptador LLM directo" para el chat del Arquitecto, buscando baja latencia. Luego el usuario fijó la **Ley 1: gratuidad total y keyless** (ADR-0007): Epsilon no puede custodiar claves de proveedor. Un adaptador que habla directo a un proveedor exigiría una clave en Epsilon.

## Decisión

El Arquitecto se implementa como un **agente de OpenCode** (`epsilon-architect`) consumido a través del **servidor local de OpenCode** (o CLI como fallback). Es "directo" en latencia (streaming por SSE del servidor local), pero **keyless**: las credenciales viven en OpenCode.

- Llama local opcional (Ollama) si el usuario prefiere un modelo local.
- Epsilon nunca ve la API key.

## Consecuencias

- ✅ Cumple la Ley 1.
- ✅ Reutiliza el mismo transporte que plan/build (una sola integración).
- ✅ Streaming de baja latencia hacia la UI.
- ⚠️ La entrevista depende de que OpenCode esté disponible (se acepta; hay fallback).
- ⚠️ Liga la Capa 1 al ecosistema OpenCode, decisión asumida por diseño.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Adaptador HTTP con clave del proveedor | Viola la Ley 1 |
| Solo Ollama local | No disponible el modelo gratuito de Zen; peor calidad de razonamiento |
| Híbrido con clave opcional | Introduce riesgo de secretos; se evita |

---
[← ADR-0009](ADR-0009-agentes-propios.md) · [Índice](../../README.md)
