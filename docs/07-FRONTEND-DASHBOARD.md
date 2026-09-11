# 07 — Frontend / Dashboard

## 1. Stack y base

React 19 · Vite 7 · Tailwind 4 · `lucide-react` · `react-markdown` · `zod`.
Se parte de `SystemHades/apps/dashboard` (probado) y se adapta a los tokens de Epsilon.

## 2. Layout de 3 paneles

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  Barra superior: proyecto · fase · estado OpenCode · persistencia · [☰ colapsar]  │
├───────────────────────┬────────────────────────┬─────────────────────────────┤
│  1. ARCHITECT CHAT    │  2. PLAN VIEWER        │  3. LIVE EXECUTION          │
│  (28%)                │  (36%)                 │  (36%)                      │
│                       │                        │                             │
│  Hilo de conversación │  Tarjetas por fase     │  Stream: 💭🔧📝▶️⏹️⚠️        │
│  Indicador de fase    │  Checkboxes            │  Árbol de razonamiento      │
│  Spec renderizada     │  Edición inline        │  Lista de archivos/diffs    │
│  CTA: Solicitar Plan  │  CTA: Implementar      │  QA Gate + SwarmTree        │
├───────────────────────┴────────────────────────┴─────────────────────────────┤
│  BARRA INFERIOR: dependencias (opencode) · umbral · [🛡️ Verificar Build] · [📥 QA]  │
└──────────────────────────────────────────────────────────────────────────────┘
```

En móvil: tabs de panel completo. En tablet: chat + plan (ejecución debajo).

## 3. Componentes

```
components/
├── layout/
│   ├── TopBar.tsx
│   ├── StatusBar.tsx            # dependencias + umbral
│   └── PanelLayout.tsx          # grid responsivo + colapso
├── architect/
│   ├── ArchitectChat.tsx
│   ├── MessageBubble.tsx
│   ├── PhaseIndicator.tsx       # DISCOVERY | SPEC_READY | EXECUTION
│   └── SpecCard.tsx             # render del bloque ```spec```
├── plan/
│   ├── PlanViewer.tsx
│   ├── PlanStepCard.tsx         # colapsable + checkbox + edición
│   └── FileTouchPills.tsx
├── execution/
│   ├── LiveExecution.tsx        # consume SSE
│   ├── EventLine.tsx            # estilo por tipo de evento
│   ├── DiffViewer.tsx
│   ├── ReasoningTree.tsx
│   └── ModifiedFiles.tsx
├── gate/
│   ├── QualityGatePanel.tsx     # verificación interna de Epsilon
│   ├── QaInbox.tsx              # QA entrante (Hades) para revisar/aprobar
│   └── FindingList.tsx
└── common/
    ├── ErrorBoundary.tsx
    ├── Skeleton.tsx
    └── StatusBadge.tsx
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
| Superficie | `#0B0B0D` / `#131316` | paneles/tarjetas |
| Hairline | `rgba(255,255,255,0.06)` | único borde |
| Texto / atenuado | `#F5F5F7` / `#8B96A5` | jerarquía |
| Activo / certificado | `#34D399` | plan listo / gate passed |
| Proceso | `#60A5FA` / `#94A3B8` | plan/build en curso |
| Pendiente | `#FBBF24` | esperando aprobación |
| Fallo | `#F87171` | error / no certificado |

Radio 8–10px (pills 999px). Sin sombras decorativas, glassmorphism, neón ni gradientes. `font-mono tabular-nums` en scores, tiempos y tokens.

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
