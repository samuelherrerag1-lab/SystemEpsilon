# 13 — Glosario (lenguaje ubicuo)

> Un término, un significado. Este glosario es normativo: el código, la UI y los documentos usan estas palabras.

| Término | Definición |
|---|---|
| **SystemEpsilon** | El proyecto completo: consola de dirección de software (AI Tech Lead & Conductor). |
| **Plano cognitivo** | Todo lo que piensa/especifica sin mutar código (Arquitecto, Planner). |
| **Plano ejecutor** | Todo lo que muta código (Builder). |
| **Compuerta de calidad** | Verificación que decide si un build se aprueba. Por defecto es la **interna** de Epsilon; Hades es una fuente externa opcional. |
| **Compuerta interna** | `InternalVerificationGate`: ejecuta typecheck/test/build en el aislamiento y produce un `QualityGateResult`. |
| **QA entrante** | Resultado de auditoría que una fuente externa (Hades) envía a Epsilon vía `/api/qa/intake` para revisión. |
| **Architect (Arquitecto)** | Rol de IA que entrevista al usuario y produce la Spec formal. |
| **Spec / Especificación** | Contrato técnico formal (`TechnicalSpec`) que traduce la idea a requisitos, criterios de aceptación, edge cases y no-objetivos. |
| **Planner** | Rol que usa el agente `plan` de OpenCode para leer el repo y proponer un plan (sin mutar). |
| **Builder** | Rol que usa el agente `build` de OpenCode para aplicar cambios en aislamiento. |
| **Verifier** | Rol que verifica el resultado (compuerta interna de Epsilon; Hades como QA externo). |
| **Conductor** | El orquestador de SystemEpsilon: mantiene el estado y las costuras entre planos. |
| **ExecutionPlan** | Plan estructurado y editable (`summary`, `risks`, `steps[]`) derivado de la Spec. |
| **PlanStep** | Paso atómico del plan (título, descripción, `filesToTouch`, `dependsOn`, `done`). |
| **AgentRun** | Una ejecución concreta de `plan`, `build` o `heal`, con su aislamiento y archivos tocados. |
| **StreamEvent** | Evento normalizado del streaming (reasoning, tool, file_edit, etc.) con `seq`. |
| **workspace_hint / Isolation** | Estrategia que separa el build del árbol principal (git worktree + snapshot). |
| **Worktree** | Copia de trabajo de git aislada por run (`epsilon/<runId>`). |
| **Snapshot** | Copia del estado de archivos (incluye ignorados) para rollback. |
| **Health Score** | Puntuación 0–100 del resultado. La produce la compuerta interna de Epsilon o, si aplica, Hades. |
| **QaReport** | Reporte de QA entrante (Hades u otra fuente) con score, dimensiones, hallazgos y estado de revisión. |
| **QualityGateResult** | Resultado normalizado de una compuerta (score, dimensiones, hallazgos, passed). |
| **Umbral (threshold)** | Score mínimo para aprobar. Default 85. |
| **Heal / Auto-corrección** | Bucle **interno de Epsilon**: verificación falla → build de corrección con OpenCode → re-verificación. |
| **Handoff** | Paquete de evidencia/hallazgos que dispara una corrección. Si viene de Hades, entra como `QaReport`. |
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
