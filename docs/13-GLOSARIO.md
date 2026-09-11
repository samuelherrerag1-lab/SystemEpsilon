# 13 — Glosario (lenguaje ubicuo)

> Un término, un significado. Este glosario es normativo: el código, la UI y los documentos usan estas palabras.

| Término | Definición |
|---|---|
| **SystemEpsilon** | El proyecto completo: consola de dirección de software (AI Tech Lead & Conductor). |
| **Plano cognitivo** | Todo lo que piensa/especifica sin mutar código (Arquitecto, Planner). |
| **Plano ejecutor** | Todo lo que muta código (Builder). |
| **Compuerta de calidad** | Verificación independiente que decide si un build se aprueba. Hoy: Hades. |
| **Architect (Arquitecto)** | Rol de IA que entrevista al usuario y produce la Spec formal. |
| **Spec / Especificación** | Contrato técnico formal (`TechnicalSpec`) que traduce la idea a requisitos, criterios de aceptación, edge cases y no-objetivos. |
| **Planner** | Rol que usa el agente `plan` de OpenCode para leer el repo y proponer un plan (sin mutar). |
| **Builder** | Rol que usa el agente `build` de OpenCode para aplicar cambios en aislamiento. |
| **Verifier** | Rol que certifica el resultado (Hades o un revisor de código). |
| **Conductor** | El orquestador de SystemEpsilon: mantiene el estado y las costuras entre planos. |
| **ExecutionPlan** | Plan estructurado y editable (`summary`, `risks`, `steps[]`) derivado de la Spec. |
| **PlanStep** | Paso atómico del plan (título, descripción, `filesToTouch`, `dependsOn`, `done`). |
| **AgentRun** | Una ejecución concreta de `plan`, `build` o `heal`, con su aislamiento y archivos tocados. |
| **StreamEvent** | Evento normalizado del streaming (reasoning, tool, file_edit, etc.) con `seq`. |
| **workspace_hint / Isolation** | Estrategia que separa el build del árbol principal (git worktree + snapshot). |
| **Worktree** | Copia de trabajo de git aislada por run (`epsilon/<runId>`). |
| **Snapshot** | Copia del estado de archivos (incluye ignorados) para rollback. |
| **Health Score** | Puntuación 0–100 calculada por Hades sobre la calidad del resultado. |
| **QualityGateResult** | Resultado normalizado de una compuerta (score, dimensiones, hallazgos, passed). |
| **Umbral (threshold)** | Score mínimo para aprobar. Default 85. |
| **Heal / Auto-corrección** | Bucle que alimenta el handoff de Hades de vuelta al Builder para corregir. |
| **Handoff** | Paquete de evidencia + `AGENT_FIX_PROMPT.md` que Hades genera para corregir. |
| **Hades** | `SystemHades` / `swarm-qa-studio`: enjambre de usuarios sintéticos que audita runtime/UX. |
| **Swarm** | Conjunto de sub-agentes auditores (State Explorer, UX Inquisitor, Adversarial Saboteur…). |
| **Skill** | Instrucción especializada en markdown que un agente carga para una tarea. |
| **Provider** | Origen de un modelo (OpenCode Zen, OpenCode Go, TokenRouter, Ollama). |
| **RoleBinding** | Asociación rol → proveedor/modelo/agente. |
| **WorkPacket** | Unidad de trabajo de un worker del enjambre (Nivel 1+). |
| **Fan-out / Fan-in** | Reparto de trabajo en paralelo y su posterior integración. |
| **MVP** | Fases F0–F6 con mono-agente. |
| **ADR** | Architecture Decision Record: documento inmutable de una decisión. |
| **ACL** | Anti-Corruption Layer: traducción que aísla el dominio de un sistema externo (Hades). |
| **Puerto / Adaptador** | Interfaz de dominio / implementación de infraestructura (hexagonal). |

---
[← DevOps](12-DEVOPS-Y-TESTING.md) · [Índice](../README.md)
