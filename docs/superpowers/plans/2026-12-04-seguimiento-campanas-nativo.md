# Seguimiento nativo de campañas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que "Campañas de Contenido" sea el tablero en vivo de una campaña (día N de M, próxima pieza, errores), con selector de cliente, y que el Studio quede como tab "Motor".

**Architecture:** Lógica pura y testeada en `lib/` (`campaignPulse`, `pickActiveCampaign`); un componente de presentación `CampaignPulseStrip`; cambios mínimos en `ContentCampaignsTab`, `AdminCampaignCalendar` y `AdminLayout`. Todo lee de Supabase vía los servicios existentes (`getTrackerOverview`, `getCampaignCalendarPieces`, `subscribeTracker`).

**Tech Stack:** React + TypeScript + Tailwind (suite CreApp), tests `node --import tsx --test` (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-04-seguimiento-campanas-nativo-design.md`

## Global Constraints

- Solo datos de Supabase; cero lectura del motor local (`:8000`) en el tablero.
- Textos en español rioplatense; sin emojis en la UI (íconos Lucide).
- Estética de la suite: `bg-[#0e0e12]`, `border-white/5`, acento `indigo`/`purple`, sin `box-shadow` ni blur nuevos.
- Sin acciones destructivas nuevas (publicar/cancelar siguen en Lanzamientos).
- Zona horaria de display: `America/Argentina/Buenos_Aires`.

## Review Focus

- Campaña sin piezas programadas: la franja no rompe ni muestra "Día NaN".
- Hoy antes de la primera pieza / después de la última: "Empieza en N días" / "Finalizada", nunca N > M.
- Todas las piezas publicadas: "próxima" es null y se muestra "Campaña completa".
- Pieza vencida (fecha pasada, sin publicar) cuenta como trabada solo pasados 30 min.
- Cliente sin campañas o con una sola cerrada: el selector no abre nada y muestra el listado.

---

### Task 1: `campaignPulse` (lógica pura)

**Files:**
- Create: `src/lib/campaignPulse.ts`
- Test: `src/lib/campaignPulse.test.ts`

**Interfaces:**
- Consumes: `CalendarPiece` (`@/lib/calendarTypes`: `date: Date | null`, `published: boolean`, `type`, `jobIdMotor`), `TrackerPiece` (`@/lib/contentTrackerTypes`: `jobIdMotor`, `publishStatus`, `publishErrorMessage`, `title`).
- Produces:
```ts
export interface PulsePiece { jobIdMotor: string; date: Date; type: string }
export interface CampaignPulse {
  phase: 'empty' | 'upcoming' | 'running' | 'finished';
  day: number;            // 1..totalDays cuando phase==='running'; 0 si no
  totalDays: number;      // días corridos inclusivos entre primera y última pieza
  daysToStart: number;    // >0 solo en 'upcoming'
  published: number; total: number;
  next: PulsePiece | null;          // primera pieza no publicada con date >= now
  lastPublished: PulsePiece | null; // publicada más reciente
  stuck: PulsePiece[];              // no publicadas, date < now - 30 min
  errors: { jobIdMotor: string; title: string | null; message: string | null }[];
}
export function campaignPulse(pieces: CalendarPiece[], tracker: TrackerPiece[], now: Date): CampaignPulse
```

- [ ] **Step 1: Write failing tests** en `campaignPulse.test.ts` con `now = new Date('2026-12-10T15:00:00-03:00')` y helper `cp(id, iso, published)`:
  - `empty`: `campaignPulse([], [], now).phase === 'empty'` y `totalDays === 0`.
  - `running`: piezas el 2026-12-01 y 2026-12-30 → `phase==='running'`, `totalDays===30`, `day===10`.
  - `upcoming`: `now` = 2026-11-28, primera pieza 2026-12-01 → `phase==='upcoming'`, `daysToStart===3`, `day===0`.
  - `finished`: `now` = 2027-01-05 → `phase==='finished'`.
  - `next`/`lastPublished`: piezas publicada 12-08, publicada 12-09, pendiente 12-11, pendiente 12-15 → `next.jobIdMotor` es la del 12-11, `lastPublished` la del 12-09, `published===2`, `total===4`.
  - todo publicado → `next === null`.
  - `stuck`: pendiente a las 14:40 con `now` 15:00 → no trabada (20 min); pendiente a las 14:20 → trabada.
  - `errors`: tracker con `publishStatus:'error'` y mensaje → aparece en `errors` con `title` y `message`; `publishStatus:'published'` no aparece.
  - Piezas con `date: null` se ignoran (no cuentan en `total`).
- [ ] **Step 2: Run** `npm test -- src/lib/campaignPulse.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3: Implement** `campaignPulse` en `src/lib/campaignPulse.ts`. Días por clave de día local en BA (reutilizar `toLocalDayKey` de `@/lib/calendarMapper`), diferencia en días calendario, no en 24 h.
- [ ] **Step 4: Run** el mismo comando → PASS.
- [ ] **Step 5: Commit** `feat(campanas): campaignPulse (día N de M, próxima, trabadas, errores)`.

### Task 2: `pickActiveCampaign` (lógica pura)

**Files:**
- Modify: `src/lib/contentTrackerView.ts` (agregar al final)
- Test: `src/lib/contentTrackerView.test.ts` (existe; agregar casos)

**Interfaces:**
- Consumes: `TrackerClient`, `TrackerCampaign`.
- Produces: `export function pickActiveCampaign(client: TrackerClient): TrackerCampaign | null` — devuelve la campaña `live` o `status==='active'` más reciente (por `month` descendente, `live` primero); `null` si no hay ninguna abierta.

- [ ] **Step 1: Write failing tests:** (a) cliente con campañas `closed` y una `active` → devuelve la activa; (b) `live` gana sobre `active`; (c) dos `active` → la de `month` mayor; (d) solo cerradas → `null`; (e) sin campañas → `null`.
- [ ] **Step 2: Run** `npm test -- src/lib/contentTrackerView.test.ts` → FAIL.
- [ ] **Step 3: Implement** `pickActiveCampaign`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(campanas): pickActiveCampaign`.

### Task 3: `CampaignPulseStrip` + integración en el detalle

**Files:**
- Create: `src/components/admin/campaigns/CampaignPulseStrip.tsx`
- Modify: `src/components/admin/campaigns/AdminCampaignCalendar.tsx` (agregar prop opcional `onLoaded?: (p: CalendarPiece[]) => void`, llamada dentro de `load` al resolver)
- Modify: `src/components/admin/campaigns/ContentCampaignsTab.tsx` (detalle: estado `calPieces`, renderizar la franja arriba del selector Calendario/Piezas)

**Interfaces:**
- Consumes: `campaignPulse` (Task 1), `TrackerCampaign.pieces` como `tracker`, `CalendarPiece[]` desde `onLoaded`.
- Produces: `export const CampaignPulseStrip: React.FC<{ pieces: CalendarPiece[]; tracker: TrackerPiece[] }>`; usa su propio tick de 60 s para `now`.

- [ ] **Step 1:** Implementar `CampaignPulseStrip`: fila de 3 tarjetas planas (sin sombras): **Avance** (`Día N de M` + barra `published/total`; `Empieza en N días` en upcoming; `Finalizada` en finished; vacío → no renderiza nada), **Próxima pieza** (tipo + `dateLabel/timeLabel` BA + countdown con `formatCountdown` de `contentTrackerView`; `Campaña completa` si `next===null`), **Atención** (errores y trabadas con título; `Todo en orden` en verde si no hay). Íconos Lucide (`CalendarClock`, `Clock`, `AlertTriangle`, `CheckCircle2`).
- [ ] **Step 2:** Agregar `onLoaded` a `AdminCampaignCalendar` y cablear en `ContentCampaignsTab` (`const [calPieces, setCalPieces] = useState<CalendarPiece[]>([])`, reset al cambiar de campaña). La franja se muestra en ambas vistas (Calendario y Piezas).
- [ ] **Step 3: Verify** `npx tsc --noEmit -p .` sin errores.
- [ ] **Step 4: Commit** `feat(campanas): franja de pulso en el detalle de campaña`.

### Task 4: Selector de cliente que abre la campaña vigente

**Files:**
- Modify: `src/components/admin/campaigns/ContentCampaignsTab.tsx` (select de cliente existente en la lista, ~línea 175)

**Interfaces:**
- Consumes: `pickActiveCampaign` (Task 2).

- [ ] **Step 1:** Al cambiar el select de cliente (`onChange`), si el valor ≠ `'all'`, buscar el cliente en `overview.clients` y, si `pickActiveCampaign(cliente)` devuelve campaña, `setOpenId(campaña.id); setView('calendar')`. Si devuelve `null`, solo filtra el listado (comportamiento actual).
- [ ] **Step 2:** En el detalle, reemplazar el botón "Todas las campañas" por una cabecera con el mismo select de cliente (para cambiar de cliente sin volver a la lista) más el botón de volver; al cambiar de cliente en el detalle aplica la misma regla.
- [ ] **Step 3: Verify** `npx tsc --noEmit -p .`; abrir `npm run dev` y comprobar: elegir cliente con campaña vigente abre su calendario; cliente solo con campañas cerradas queda en la lista.
- [ ] **Step 4: Commit** `feat(campanas): selector de cliente abre la campaña vigente`.

### Task 5: Tab "Motor"

**Files:**
- Modify: `src/components/admin/AdminLayout.tsx` (grupo que contiene `id: 'content_creator'`, ~línea 196)

- [ ] **Step 1:** Cambiar `label` de `content_creator` a `'Motor'` y moverlo del grupo de trabajo a la categoría de recursos/configuración (la última categoría no financiera; si no existe, al final del grupo con los demás ítems, después de `launches`). Mantener `studioMode` y el `id`.
- [ ] **Step 2:** Actualizar el título de pestaña si usa el label (revisar `currentTabLabel`).
- [ ] **Step 3: Verify** `npx tsc --noEmit -p .` y `npm test` (todo verde); `npx vite build` OK.
- [ ] **Step 4: Commit** `refactor(nav): Creador de Contenidos pasa a Motor`.

### Task 6: Verificación visual

- [ ] **Step 1:** `npm run dev`, abrir `/admin?tab=content_campaigns` con un cliente con campaña activa; confirmar franja, calendario, selector y que "Motor" abre el Studio como antes. Reportar lo observado (o que no se pudo abrir).
