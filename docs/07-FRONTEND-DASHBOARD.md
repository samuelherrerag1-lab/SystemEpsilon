# 07 — Frontend / Dashboard

## 1. Stack y base

React 19 · Vite 7 · Tailwind 4 · `lucide-react` · `react-markdown` · `zod`.
**Referencia de diseño:** `Mockup.html` (en la raíz del repo) — topbar con *stage tracker*, 3 paneles colapsables, modales y barra de estado. Los tokens viven en `apps/dashboard/src/index.css` (`@theme`).

## 2. Layout

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  TOPBAR: ε · proyecto · [Entrevista→Plan→Build→Verificación] · QA · modelo · ⌘K · paneles │
├───────────────────────┬────────────────────────┬─────────────────────────────┤
│  1. ARQUITECTO (30%)  │  2. PLAN (35%)         │  3. EJECUCIÓN EN VIVO (flex) │
│  chat streaming +     │  steps + DAG +         │  razonamiento, tools, diffs, │
│  spec card            │  Aprobar/Ejecutar      │  filtros, abortar            │
├───────────────────────┴────────────────────────┴─────────────────────────────┤
│  STATUS BAR: OpenCode · Hades QA · Postgres                                  │
└──────────────────────────────────────────────────────────────────────────────┘
  Modales: Modelos/Hot-swap · Compuerta · Spec · Paleta de comandos (⌘K)
```

Paneles **colapsables** (toggles en la topbar). Progressive disclosure: el detalle pesado va en modales.

## 3. Componentes (implementados)

```
components/
├── TopBar.tsx            # marca, proyecto, stage tracker, modelo, toggles de panel
├── ArchitectChat.tsx     # chat streaming + spec card ("Ver Especificación")
├── PlanViewer.tsx        # steps colapsables + DAG + Aprobar/Ejecutar Build
├── LiveExecution.tsx     # SSE: razonamiento, tools, diffs, filtros, abortar
├── QualityGatePanel.tsx  # verificación interna
├── QaInbox.tsx           # QA entrante (Hades): revisar/aprobar/rechazar/ejecutar
├── ModelsModal.tsx       # registro de modelos y hot-swap (keyless)
├── GateModal.tsx         # desglose de compuerta (score + dimensiones + hallazgos)
├── SpecModal.tsx         # especificación completa
├── CommandPalette.tsx    # ⌘K / Ctrl+K de acciones
├── VaultView.tsx         # grafo de conocimiento (Obsidian/Graphiti) en canvas
└── StatusBar.tsx         # OpenCode · Hades · Postgres
```

Además, la topbar conmuta entre **Conductor** (3 paneles) y **Vault** (grafo). Ver [22 — Vault & Graphiti](22-VAULT-Y-GRAPHITI.md).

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
