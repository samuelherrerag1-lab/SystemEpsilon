# 07 — Frontend / Dashboard

## 1. Stack y base

React 19 · Vite 7 · Tailwind 4 · `lucide-react` · `react-markdown` · `zod`.
**Referencia de diseño:** `Mockup-2.html` (raíz del repo) — sidebar + 5 vistas. Tokens en `apps/dashboard/src/index.css` (`@theme app-*`, paleta titanio `#16161a`).

## 2. Layout (shell Mockup-2)

```
┌───────────────┬──────────────────────────────────────────────────────────┐
│  SIDEBAR      │  TOPBAR: breadcrumbs · Vault · Hades % · ⌘K · worktrees   │
│  ε marca      ├──────────────────────────────────────────────────────────┤
│  Nueva sesión │   VISTA ACTIVA                                            │
│  Nav (5):     │   1. Conductor & Chat (mensajes + plan vivo)              │
│   Conductor   │   2. Obsidian Graph Vault (canvas + search + timeline)    │
│   Vault       │   3. Swarm DAG & Tareas                                   │
│   Swarm       │   4. Diff Studio                                          │
│   Diff Studio │   5. Hades QA Lab                                         │
│   Hades Lab   │                                                           │
│  Historial    │                                                           │
│  Modelo/estado│                                                           │
└───────────────┴──────────────────────────────────────────────────────────┘
  Overlays: Worktree drawer · Modales (modelos, spec) · Paleta de comandos
```

## 4. Chat fluido (Conductor)

- **Envío optimista:** el mensaje del usuario aparece **de inmediato** (antes de la respuesta).
- **Burbuja en vivo del Arquitecto:** al enviar se muestra una burbuja de "Pensando…" y, en cuanto llegan, se renderiza el **trace** en vivo: razonamiento (💭), tool-calls (🔧), pasos (▶️/⏹️) y errores (⚠️). El texto final llega con **efecto typed** (tokens en streaming + caret).
- **Fluidez:** auto-scroll al fondo, animación `msg-enter` por mensaje, indicador de escritura.
- El transporte SSE del Arquitecto emite eventos `token`, `reasoning`, `tool`, `step`, `trace_error`, `fallback` y `done`.

## 5. Componentes (implementados)

```
components/
├── Sidebar.tsx           # nav 5 vistas + historial de sesiones + modelo + estado
├── TopBar.tsx            # breadcrumbs + quick links + ⌘K + worktrees
├── ConductorView.tsx     # chat + artefacto de plan vivo + input
├── VaultView.tsx         # grafo (fuerzas), búsqueda, timeline, comunidades
├── SwarmView.tsx         # DAG/tareas (spec → Kahn → workers → gate)
├── DiffStudioView.tsx    # archivos modificados + diff
├── HadesLabView.tsx      # compuerta (4 dimensiones) + QA entrante
├── WorktreeDrawer.tsx    # worktrees activos
├── ModelsModal.tsx       # registro de modelos y hot-swap (keyless)
├── SpecModal.tsx         # especificación completa
├── ToolsModal.tsx        # catálogo de herramientas/MCP (GET /api/tools)
└── CommandPalette.tsx    # ⌘K / Ctrl+K de acciones y navegación
```

## 4. Gestión de estado

- **Server state:** fetch + SSE; sin librería global pesada.
- **Stream:** `EventSource` por `runId` con reconexión exponencial (patrón `SystemHades/App.tsx:120-165`); la reanudación es **automática** por `Last-Event-ID` (ADR-0015), sin lógica propietaria en el cliente.
- **UI state local:** `useState`/`useReducer`; persistencia de sesión y plan activo en `localStorage`.
- **Trazabilidad offline:** ante corte, se conserva el último estado y se avisa; nunca se vacía la UI.

## 5. Consumo SSE (pseudo)

```ts
const es = new EventSource(`/api/builds/${runId}/stream`);
es.addEventListener('stream', (e) => appendEvent(JSON.parse(e.data)));
es.addEventListener('gate',   (e) => setGate(JSON.parse(e.data)));
es.addEventListener('done',   () => es.close());
es.onerror = () => scheduleReconnect();   // backoff 1s→15s, mantiene lastSeq
```

## 6. Diseño visual (tokens, no inventar)

| Token | Valor | Uso |
|---|---|---|
| Base | `#000000` | fondo raíz |
| `brand-bg` | `#09090b` | paneles |
| `brand-surface` | `#111114` / `#18181c` | tarjetas |
| Hairline | `rgba(255,255,255,0.07)` | único borde |
| Texto / atenuado | `#e4e4e7` / `#71717a` | jerarquía (zinc) |
| Activo / certificado | `#10b981` | plan listo / gate passed |
| Proceso | `#3b82f6` / `#6366f1` (accent) | plan/build en curso |
| Cognitivo | `#8b5cf6` | arquitecto/razonamiento |
| Pendiente | `#f59e0b` | esperando aprobación |
| Fallo | `#f87171` | error / no aprobado |

Tipografía: **Inter** (texto) · **JetBrains Mono** (datos). Radios 6–12px. Sin sombras decorativas, glassmorphism, neón ni gradientes (salvo el logo ε).

## 7. Accesibilidad (basada en hallazgos reales de Hades)

> Hades detectó fallos reales: "raw artifacts visibles (undefined/NaN)", "multimedia sin alt", "clipping". Epsilon los evita desde el diseño.

- `safeText(value, fallback)` en todo render dinámico (nunca imprimir `undefined`/`NaN`).
- `role="status" aria-live="polite"` para estados; `aria-pressed` en toggles.
- Foco visible (`focus-visible:ring`), navegación por teclado (j/k/Enter como en QA-solver).
- Contraste AA; nada crítico dependiente solo de color (icono + texto).
- `<button>`/`<a>` semánticos; sin `div` clickeables.

## 8. Manejo de errores visibles

- `ErrorBoundary` por sección (un panel no tumba la app).
- Estados vacíos con mensaje y acción (no pantallas en blanco).
- Banners para offline / OpenCode no disponible / QA pendiente de revisión.

## 9. i18n y copy

- Español latino (mercado del usuario); copy directo, sin jerga innecesaria.
- Botones con verbo + objeto ("Solicitar Plan a OpenCode", "Implementar Plan (Modo Build)").

---
[← Backend](06-BACKEND.md) · [Índice](../README.md) · [Siguiente: Seguridad →](08-SEGURIDAD-Y-AISLAMIENTO.md)
