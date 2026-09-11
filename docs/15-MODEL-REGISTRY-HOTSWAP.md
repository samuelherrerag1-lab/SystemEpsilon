# 15 — Registro de modelos y hot-swap

> Requisito crítico del usuario: **poder cambiar el modelo en caliente, en cualquier momento, y que se aplique de inmediato.** Restricción: **Ley 1 (gratuito y keyless)**.

## 1. Principio

Epsilon **no autentica proveedores**. Solo mantiene un **registro de identificadores** (`providerID`/`modelID`) y delega todo el acceso a OpenCode. Cambiar de modelo = cambiar el identificador que se manda a OpenCode. Nada de claves.

## 2. Fuentes del registro (keyless)

| Fuente | Endpoint / comando | Devuelve |
|---|---|---|
| Proveedores conectados | `GET /provider` | `{ all, default, connected }` |
| Proveedores y modelos | `GET /config/providers` | `providers[]`, `default{}` |
| Modelos del CLI | `opencode models [provider]` | lista `provider/model` |
| Agentes | `GET /agent` | agentes disponibles |

El registro se **cachea** en Epsilon (`ProviderConfig`/`RoleBinding`) y se refresca bajo demanda (botón "Actualizar modelos"). Nunca se persisten credenciales.

## 3. Tres mecanismos de aplicación (inmediatez)

| Mecanismo | Alcance | Inmediatez | Uso |
|---|---|---|---|
| **`model` en el body del mensaje** (`POST /session/:id/message` o `prompt_async`) | Un turno | Inmediata | Cambio puntual por tarea |
| **`POST /api/session/{id}/model`** (v2) | Turnos siguientes de la sesión | Inmediata | Cambiar el modelo del rol en vivo |
| **`PATCH /config`** | Default del servidor | Inmediata para nuevos turnos | Fijar el default del equipo |
| `--model` al invocar el CLI | Cada proceso | Inmediata | Transporte CLI (fallback) |

**Semántica garantizada:** el turno **en curso** no se interrumpe (el modelo ya está generando); el **siguiente** turno usa el modelo nuevo. Eso es "en caliente e inmediato" sin reiniciar nada.

## 4. Enlaces por rol (role bindings)

El sistema modela el cambio como edición de `RoleBinding`:

```json
{
  "roles": [
    { "role": "architect", "agent": "epsilon-architect", "providerId": "opencode", "model": "<free-model>" },
    { "role": "planner",   "agent": "epsilon-planner",   "providerId": "opencode", "model": "<free-model>" },
    { "role": "builder",   "agent": "epsilon-builder",   "providerId": "opencode", "model": "<free-model>" }
  ]
}
```

Cambiar de modelo en la UI actualiza el `RoleBinding` en Postgres (`settings`) y, si la sesión ya existe, dispara `POST /session/:id/model` (v2) o incluye `model` en el próximo mensaje. **Cero reinicios.**

## 5. Flujo de cambio en caliente

```mermaid
sequenceDiagram
  participant U as Usuario (UI)
  participant API as epsilon-api
  participant DB as Postgres
  participant OC as OpenCode server
  U->>API: Selecciona nuevo modelo para "builder"
  API->>API: valida contra registro (GET /config/providers, cache)
  API->>DB: guarda RoleBinding
  alt sesión activa
    API->>OC: POST /api/session/{id}/model  (o model en próximo mensaje)
  else sesión nueva
    API->>OC: se usará en POST /session
  end
  API-->>U: "Modelo activo: provider/model (aplica al siguiente turno)"
```

## 6. Cambio de proveedor sin conflicto (preparado para el enjambre)

- El registro marca `connected` por proveedor; los no conectados no se ofrecen.
- Para trabajo paralelo (Nivel 1+), el planificador de roles asigna **proveedores distintos** a workers concurrentes (ver `docs/03`).
- Epsilon nunca "gestiona cuota": solo evita concentrar el mismo proveedor cuando hay paralelismo.

## 7. UI de modelos (Panel / barra inferior)

- Selector por rol: Arquitecto, Planner, Builder, Verificador.
- Muestra: proveedor, modelo, tier, estado `connected`, si es local.
- Botón "Actualizar registro" (relee de OpenCode).
- Aviso: "aplica al siguiente turno; las ejecuciones en curso no se interrumpen".
- Nunca muestra ni pide claves (Ley 1).

## 8. Errores y degradación

| Caso | Comportamiento |
|---|---|
| Modelo elegido ya no existe | Se marca inválido; se sugiere el default del proveedor |
| Proveedor desconectado | Se deshabilita; mensaje con acción para abrirlo en OpenCode |
| `StructuredOutputError` | Fallback al parser heurístico; se registra |
| Servidor caído | Cambio queda guardado y se aplica al reconectar |

## 9. Persistencia

- Tabla `settings`: `role_bindings` (JSONB), `active_models`, `updated_at`.
- Tabla `model_catalog`: caché del registro (no credenciales).
- `decisions`: cada cambio de modelo relevante.

## 10. Cumplimiento

- **Ley 1:** no hay campo de API key en ningún esquema.
- **Ley 10:** añadir un proveedor = registrarlo en OpenCode; Epsilon solo lo lista.
- **ADR-0008.**

---
[← Transporte](14-TRANSPORTE-OPENCODE.md) · [Índice](../README.md) · [Siguiente: Agentes y Skills →](16-AGENTES-Y-SKILLS.md)
