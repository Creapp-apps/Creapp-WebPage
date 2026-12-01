# Dashboard "Hoy" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar el dashboard admin de ventas por un tablero "Hoy": semáforo por cliente, próxima publicación y salud del cron, solo lectura.

**Architecture:** Una función pura `buildClientHealth` (con tests) combina `LaunchPiece[]` (de `getLaunchesOverview`), `TrackerClient[]` (de `getTrackerOverview`) y el estado del cron. Un hook trae ambos overviews con realtime y tolera que falle uno. `DashboardTab` muestra el panel nuevo para admin y deja intacto el de vendedores.

**Tech Stack:** React + TypeScript + Tailwind + framer-motion, Supabase (lectura), tests con `node --test` + `tsx` (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-01-admin-dashboard-hoy-design.md`

## Global Constraints

- Solo lectura: ningún botón del dashboard escribe, reintenta, publica ni cancela.
- Sin migración SQL ni cambios de backend.
- Umbral de amarillo por publicación inminente: 24 h. Máximo 2 motivos visibles por chip, con "+N más".
- Reutilizar `computeCronHealth` e `isStuck` (`src/lib/launchesView.ts`); no duplicar su lógica.
- Un cliente se une entre fuentes por slug: `LaunchPiece.clientId` === `TrackerClient.slug`.
- Estados de pieza no terminales: `queued`, `containerizing`, `ready`, `publishing`. Ignorar `published` y `cancelled`.
- El dashboard de vendedores (no admin) no cambia.
- Textos en español rioplatense (es-AR), estilo visual oscuro/violeta actual.
- Tests en `src/lib/*.test.ts` (el glob de `npm test`).

## Review Focus

- Pieza con `scheduledAt` nulo: no es "próxima" y no rompe el orden.
- Cliente con piezas en lanzamientos pero ausente del tracker (campaña en vivo sin review): igual aparece, sin progreso.
- Cron `down`/`error` sin ninguna pieza programada: el cliente no se pinta rojo.
- Pieza `error` con `errorMessage` nulo: el motivo usa un texto por defecto, no "null".
- Una de las dos fuentes falla al leer: se muestra lo que llegó más un aviso, la pantalla no se cae.

---

### Task 1: Lógica pura `buildClientHealth`

**Files:**
- Create: `src/lib/dashboardHoy.ts`
- Test: `src/lib/dashboardHoy.test.ts`

**Interfaces:**
- Consumes: `LaunchPiece` (`./launchesTypes`), `TrackerClient` (`./contentTrackerTypes`), `CronState` (`./launchesView`).
- Produces:
  - `type Semaforo = 'red' | 'yellow' | 'green' | 'gray'`
  - `interface NextPublication { pieceTitle: string; platform: string | null; scheduledAt: string }`
  - `interface ClientHealth { slug: string; name: string; logoUrl: string | null; semaforo: Semaforo; motivos: string[]; next: NextPublication | null; campaignTitle: string | null; progress: { approved: number; total: number } | null }`
  - `buildClientHealth(input: { pieces: LaunchPiece[]; clients: TrackerClient[]; cronState: CronState; now: Date }): ClientHealth[]` — ordenada: red, yellow, green, gray; dentro de cada grupo por `next.scheduledAt` ascendente (sin `next` al final), luego nombre.
  - `nextAgencyPublication(list: ClientHealth[]): (NextPublication & { clientName: string }) | null`
  - `formatCountdown(iso: string, now: Date): string` — `"en 3 h 12 min"`, `"en 25 min"`, `"en 2 días"`, `"atrasada 40 min"` si ya pasó.

- [ ] **Step 1: Write the failing tests** en `dashboardHoy.test.ts` (mismo estilo que `launchesView.test.ts`, helpers `now`, `inH`). Casos con sus asserts:
  - `piece error → red`: `semaforo === 'red'` y `motivos[0]` contiene el título y el `errorMessage`.
  - `error sin errorMessage`: el motivo contiene `"sin detalle"` y no contiene `"null"`.
  - `stuck → red` con motivo que contiene `"trabada"`.
  - `cron down con piezas programadas → red` con motivo que contiene `"cron"` (insensible a mayúsculas); `cron down sin piezas programadas → no red`.
  - `counts.changes > 0 → yellow` con motivo `"1 pidió cambios"`; `counts.pending = 3 → yellow` con motivo `"3 sin revisar"`.
  - `publica en 10 h sin coverUrl → yellow`; `publica en 30 h sin coverUrl → no yellow`.
  - `todo ok → green`; `sin campaña activa y sin piezas no terminales → gray`.
  - `next`: elige el `scheduledAt` más cercano entre no terminales; ignora `published`, `cancelled` y `scheduledAt` nulo.
  - `cliente solo en lanzamientos (no en tracker)` aparece con `progress === null`.
  - Orden: red antes que yellow antes que green; dos verdes ordenados por próxima publicación.
  - `formatCountdown`: `inH(3.2)` → `"en 3 h 12 min"`; 25 min → `"en 25 min"`; pasada 40 min → `"atrasada 40 min"`.
  - `nextAgencyPublication` devuelve la más cercana de toda la lista con `clientName`, o `null` si ninguna.
- [ ] **Step 2: Run** `node --import tsx --test src/lib/dashboardHoy.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3: Implement** `dashboardHoy.ts` según la Interfaces. Notas: título de pieza con `pieceTitle`-like local (`title?.trim() || 'Pieza sin título'`); motivos de rojo primero, luego amarillo; `progress` y `campaignTitle` salen de la primera campaña `active` del tracker usando `campaignProgress` de `contentTrackerView.ts`; "cliente activo" = tiene campaña `active` o alguna pieza no terminal.
- [ ] **Step 4: Run** el mismo comando → PASS; luego `npm test` completo → sin regresiones.
- [ ] **Step 5: Commit** `feat(dashboard): lógica pura de salud por cliente`.

### Task 2: Hook de datos `useDashboardHoy`

**Files:**
- Create: `src/components/admin/dashboard/useDashboardHoy.ts`

**Interfaces:**
- Consumes: `getLaunchesOverview`, `subscribeLaunches` (`@/lib/launchesService`); `getTrackerOverview`, `subscribeTracker` (`@/lib/contentTrackerService`); `computeCronHealth` (`@/lib/launchesView`); `buildClientHealth`, `nextAgencyPublication` (Task 1).
- Produces: `useDashboardHoy(): { loading: boolean; clients: ClientHealth[]; next: ReturnType<typeof nextAgencyPublication>; cron: CronHealth; warnings: string[]; now: Date }`.

- [ ] **Step 1: Implement** el hook: carga inicial con `Promise.allSettled` de ambos overviews; si uno falla, usa `[]` para esa fuente y agrega a `warnings` (`"No se pudieron leer las campañas"` / `"No se pudieron leer las publicaciones"`); `cron` con `computeCronHealth(overview.cronRuns, now)` (si falló lanzamientos, `state: 'down'` NO se asume: usar `{ state: 'stale', lastRunAt: null, ageMin: null }` y el warning); se suscribe a ambos `subscribe*` y recarga; `now` se refresca cada 30 s con un `setInterval` limpiado en cleanup; limpia suscripciones al desmontar.
- [ ] **Step 2: Verify** `npx tsc --noEmit` sin errores nuevos.
- [ ] **Step 3: Commit** `feat(dashboard): hook de datos del tablero Hoy`.

### Task 3: Componentes del panel

**Files:**
- Create: `src/components/admin/dashboard/AgencyTodayPanel.tsx`
- Create: `src/components/admin/dashboard/ClientHealthChip.tsx`

**Interfaces:**
- Consumes: `useDashboardHoy` (Task 2), `ClientHealth`, `formatCountdown` (Task 1), `AdminTab` (`../AdminLayout`).
- Produces: `AgencyTodayPanel: React.FC<{ onNavigateTab: (tab: AdminTab) => void }>` (default y named export); `ClientHealthChip: React.FC<{ health: ClientHealth; now: Date }>`.

- [ ] **Step 1: Implement `ClientHealthChip`**: logo o nombre, punto de color del semáforo (rojo `rose`, amarillo `amber`, verde `emerald`, gris `zinc`), campaña activa con progreso `11/20`, próxima publicación (`"hoy 19:00 · en 3 h 12 min"`, hora con `toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })`), hasta 2 motivos y `"+N más"`. Borde y fondo rojo suave si `semaforo === 'red'`. Sin botones de acción.
- [ ] **Step 2: Implement `AgencyTodayPanel`** con las secciones del spec: (1) franja de estado: cron (ok / atrasado / caído con "hace X min") y cantidad de clientes con error; (2) bloque "Próxima publicación de la agencia" (o texto vacío "No hay publicaciones programadas"); (3) lista de chips ordenada (rojo/amarillo/verde) — dos columnas en desktop; (4) sección plegada "Sin actividad (N)" con los grises; (5) aviso discreto por cada `warnings`; estado de carga con skeleton simple. Click en la franja de cron o en un chip llama `onNavigateTab('launches')` / `onNavigateTab('campaigns')` (verificar los ids reales de `AdminTab` en `AdminLayout.tsx` y usarlos).
- [ ] **Step 3: Verify** `npx tsc --noEmit` sin errores nuevos.
- [ ] **Step 4: Commit** `feat(dashboard): panel Hoy con chips por cliente`.

### Task 4: Integrar en `DashboardTab`

**Files:**
- Modify: `src/components/admin/DashboardTab.tsx`

**Interfaces:**
- Consumes: `AgencyTodayPanel` (Task 3).

- [ ] **Step 1: Modify** `DashboardTab`: cuando `isAdmin`, el orden es `AgencyTodayPanel` → franja chica de ventas (los 4 `adminKpis` actuales en una fila compacta, tipografía y padding menores) → Accesos Rápidos en una sola columna; se elimina el hero banner y el embudo de 8 etapas del render admin. Cuando no es admin, se mantiene el render actual completo sin cambios. Eliminar imports que queden sin uso.
- [ ] **Step 2: Verify** `npx tsc --noEmit` y `npm test` → sin errores.
- [ ] **Step 3: Verify visual**: `npm run dev`, abrir el admin y comprobar: (a) tablero con clientes reales, (b) estado vacío si no hay datos, (c) vista de vendedor intacta (probar con un usuario no admin si es posible; si no, revisar por código que la rama no cambió).
- [ ] **Step 4: Commit** `feat(dashboard): tablero Hoy reemplaza el panel de ventas para admin`.

### Task 5: Verificación final

- [ ] **Step 1:** `npm test` y `npx tsc --noEmit` y `npm run build` → todos pasan.
- [ ] **Step 2:** Releer el spec punto por punto contra lo construido; anotar divergencias.

## Self-review

- Cobertura del spec: semáforo (T1), fuentes y realtime (T2), UI y estados vacío/error (T3), vendedores intactos y ventas a franja chica (T4). Token de Meta fuera de alcance, según spec.
- Firmas consistentes entre tareas: `ClientHealth`, `buildClientHealth`, `nextAgencyPublication`, `formatCountdown`, `useDashboardHoy`.
