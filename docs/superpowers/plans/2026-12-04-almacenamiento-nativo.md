# Almacenamiento nativo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pestaña nativa "Almacenamiento" en la suite que lista cada pieza con su estado, peso en nube (R2) y local, recomienda qué purgar y libera espacio de forma segura.

**Architecture:** El motor suma lógica pura (`recommend`), un inventario por pieza y una purga ampliada (nube + local con papelera) en `src/core/storage_admin.py`, expuestos por endpoints en `src/web/app.py`. La suite consume esos endpoints (solo con el motor conectado) con `storageService.ts`/`storageView.ts` y una pestaña `StorageTab`.

**Tech Stack:** Motor: Python/FastAPI/pytest (`.venv/bin/python -m pytest`). Suite: React+TS+Tailwind, `npm test` (`node --import tsx --test`).

**Spec:** `docs/superpowers/specs/2026-12-04-almacenamiento-nativo-design.md` (repo suite). Motor: `/Users/sebamaza/Desktop/PROYECTOS DEV/Creador de Contenidos` (tareas 1-3). Suite: `/Users/sebamaza/Desktop/CREAPP/creapp---fintech-innovation-hub` (tareas 4-6).

## Global Constraints

- Publicada = recibo local o `scheduled_posts.status='published'` (reusar `is_published`). Umbral "purgable ya": `RECENT_DAYS = 14`.
- Programada/en cola/publicando NUNCA se purga, aunque el cliente lo pida: el servidor revalida.
- Local: solo `storage/jobs/<job_id>/renders` y `assets`; papelera `storage/.trash/<job_id>/<YYYYmmddTHHMMSS>/` con retención 30 días. Nube: se borra directo.
- Nunca tocar `src/remotion/public`, `storage/clients/**`, specs, perfiles, música.
- Endpoints nunca devuelven 500 por fallas de Supabase/R2: degradan con flags `available`.
- UI en español rioplatense, sin emojis, íconos Lucide, estética de la suite (`bg-[#0e0e12]`, `border-white/5`), sin box-shadow/blur nuevos.

## Review Focus

- Supabase caído y sin recibo local: la pieza NO puede quedar como purgable ni aceptar purga (podría estar programada). Test en Tarea 3.
- `job_id` con `../` o inexistente en el body de purga: rechazado, nada fuera de `storage/jobs` se toca.
- Pieza programada con `targets` forzados desde el cliente: rechazada en servidor.
- Restaurar desde papelera cuando ya existe `renders/` nuevo: no pisa; devuelve error claro.
- Publicada sin fecha conocida: recomendación `wait`, nunca `purge_now`.

---

### Task 1: `recommend` y clasificación de estado (motor)

**Files:**
- Modify: `src/core/storage_admin.py`
- Test: `tests/test_storage_admin.py`

**Interfaces:**
- Produces:
```python
RECENT_DAYS = 14
def classify_state(sched_status: Optional[str], local_published: bool) -> str   # 'published'|'scheduled'|'error'|'unused'
def recommend(state: str, days_since_published: Optional[int]) -> str            # 'purge_now'|'wait'|'protected'|'review'
```

- [ ] **Step 1: Write failing tests** (agregar a `tests/test_storage_admin.py`): `classify_state('published', False)=='published'`; `('queued', False)=='scheduled'` y lo mismo para `containerizing|ready|publishing`; `('error', False)=='error'` y `('failed', False)=='error'`; `(None, True)=='published'`; `(None, False)=='unused'`; recibo local gana sobre `'queued'` solo si `sched_status` es None. `recommend('published', 14)=='purge_now'`, `('published', 13)=='wait'`, `('published', None)=='wait'`, `('scheduled', 99)=='protected'`, `('error', 99)=='review'`, `('unused', None)=='review'`.
- [ ] **Step 2: Run** `.venv/bin/python -m pytest tests/test_storage_admin.py -q` → Expected: FAIL (AttributeError).
- [ ] **Step 3: Implement** ambas funciones puras en `storage_admin.py`.
- [ ] **Step 4: Run** el mismo comando → Expected: PASS.
- [ ] **Step 5: Commit** `feat(storage): classify_state y recommend`.

### Task 2: Inventario por pieza + `GET /api/storage/inventory` (motor)

**Files:**
- Modify: `src/core/storage_admin.py`, `src/web/app.py` (junto a `/api/storage/usage`, ~línea 6723)
- Test: `tests/test_storage_inventory.py` (nuevo)

**Interfaces:**
- Consumes: `classify_state`, `recommend` (Tarea 1); `SupabaseSync().scheduled_posts_schedule() -> {job_id: {scheduled_at, status, platform}}`; `_storage().list_objects(prefix)`, `_storage().public_key_prefix(job_id, client_id, campaign_id)`; `_client_campaign(job_id)`; `settings.STORAGE_DIR`.
- Produces:
```python
def _dir_bytes(path: Path) -> int
def storage_inventory(now: Optional[datetime] = None) -> dict
# {"available": {"cloud": bool, "local": True, "state": bool},
#  "jobs": [{"job_id","title","client_id","campaign_id","type","state","published_days"(int|None),
#            "scheduled_at"(str|None),"cloud_bytes","local_bytes","recommendation"}],
#  "totals": {"cloud_bytes","local_bytes"}}
```
Título: `film_manifest.json`/`publish_copy.json` (`title`/`caption` primera línea) o `job_id`; tipo desde `strategy_manifest.json` (`format_type`) o `"reel"`. `published_days` = días enteros desde `scheduled_at` (hora de publicación). Se saltean carpetas que empiezan con `.`.

- [ ] **Step 1: Write failing tests** con `tmp_path` como `settings.STORAGE_DIR` (monkeypatch), `SupabaseSync` y `_storage` falsos: (a) job con `scheduled_posts` `published` hace 20 días y `renders/final_render.mp4` de 1000 bytes → `state=='published'`, `local_bytes==1000`, `recommendation=='purge_now'`; (b) job `queued` → `protected`; (c) job sin fila ni recibo → `unused`/`review`; (d) Supabase lanza excepción → `available.state is False` y NINGÚN job con `purge_now`; (e) carpeta `.trash` ignorada; (f) `cloud_bytes` suma los objetos del prefijo de la pieza.
- [ ] **Step 2: Run** `.venv/bin/python -m pytest tests/test_storage_inventory.py -q` → Expected: FAIL.
- [ ] **Step 3: Implement** `_dir_bytes` y `storage_inventory` (una lectura de `list_objects("clients/")` agrupada por prefijo de pieza, una lectura de Supabase); endpoint `GET /api/storage/inventory` que envuelve en try/except y devuelve `{"status":"ok", **inventory}` o el esqueleto vacío con flags en False.
- [ ] **Step 4: Run** tests del archivo + `tests/test_storage_endpoints.py -q` → Expected: PASS.
- [ ] **Step 5: Commit** `feat(storage): inventario por pieza`.

### Task 3: Purga ampliada, papelera, historial, restauración (motor)

**Files:**
- Modify: `src/core/storage_admin.py`, `src/web/app.py` (`POST /api/storage/purge` ~6745; nuevos `POST /api/storage/restore`, `GET /api/storage/history`)
- Test: `tests/test_storage_purge_v2.py` (nuevo)

**Interfaces:**
- Consumes: `storage_inventory` (Tarea 2) para revalidar estado; `purge_job_media` existente para la nube.
- Produces:
```python
TRASH_DAYS = 30
def purge_job(job_id: str, targets: list[str], force_unused: bool = False, now: Optional[datetime] = None) -> dict
# {"job_id","purged":bool,"reason":str,"freed_cloud_bytes":int,"freed_local_bytes":int}
def restore_job(job_id: str) -> dict          # {"restored":bool,"reason":str}
def list_history() -> list[dict]              # más reciente primero; storage/purge_history.json
def cleanup_trash(now: Optional[datetime] = None) -> int   # bytes liberados de la papelera > 30 días
```
`POST /api/storage/purge` body: `{job_ids, confirm:true, targets?:["cloud","local"] (default ["cloud"]), force_unused?:bool}`; la respuesta conserva `results` y `freed_bytes` actuales y suma `freed_cloud_bytes`/`freed_local_bytes`.

- [ ] **Step 1: Write failing tests:** (a) pieza `published` + `targets=["local"]` mueve `renders/` a `.trash/<job>/<ts>/renders` y `freed_local_bytes==` tamaño; (b) `targets=["cloud"]` llama `delete_prefix` y no toca disco; (c) pieza `scheduled` → `purged False`, reason "programada", nada borrado ni movido, aunque `force_unused=True`; (d) pieza `unused` sin `force_unused` → rechazada; con `force_unused=True` y estado verificado → permitida; (e) Supabase caído y sin recibo → rechazada con reason "no se pudo verificar el estado"; (f) `job_id="../x"` o inexistente → rechazada; (g) `restore_job` devuelve `renders/` a su lugar; si ya existe `renders/` → `restored False` y no pisa; (h) `cleanup_trash` borra solo lo de más de 30 días; (i) cada purga exitosa agrega una entrada `{ts,job_id,targets,freed_cloud_bytes,freed_local_bytes}` a `purge_history.json`; (j) endpoint sin `confirm:true` → 400 (ya existente, no regresa).
- [ ] **Step 2: Run** `.venv/bin/python -m pytest tests/test_storage_purge_v2.py -q` → Expected: FAIL.
- [ ] **Step 3: Implement** funciones y endpoints. Revalidación: reconstruir el estado de la pieza con la misma lógica del inventario (función interna compartida) y exigir `state=='published'` (o `unused` con `force_unused` y `available.state`). Escritura del historial atómica (tmp + rename).
- [ ] **Step 4: Run** `.venv/bin/python -m pytest tests/test_storage_purge_v2.py tests/test_storage_admin.py tests/test_storage_endpoints.py tests/test_storage_inventory.py -q` → Expected: PASS.
- [ ] **Step 5: Commit** `feat(storage): purga nube+local con papelera, historial y restauración`.

### Task 4: Servicio y lógica de vista (suite)

**Files:**
- Create: `src/lib/storageService.ts`, `src/lib/storageView.ts`
- Test: `src/lib/storageView.test.ts`

**Interfaces:**
- Produces:
```ts
export type StorageState = 'published' | 'scheduled' | 'error' | 'unused';
export type Recommendation = 'purge_now' | 'wait' | 'protected' | 'review';
export interface StorageItem { job_id: string; title: string; client_id: string | null; campaign_id: string | null; type: string; state: StorageState; published_days: number | null; scheduled_at: string | null; cloud_bytes: number; local_bytes: number; recommendation: Recommendation }
export interface Inventory { available: { cloud: boolean; local: boolean; state: boolean }; jobs: StorageItem[]; totals: { cloud_bytes: number; local_bytes: number } }
export type Target = 'cloud' | 'local';
// storageService.ts (base http://localhost:8000)
export function fetchInventory(): Promise<Inventory>
export function purgeJobs(jobIds: string[], targets: Target[], forceUnused?: boolean): Promise<{ freed_cloud_bytes: number; freed_local_bytes: number; results: { job_id: string; purged: boolean; reason?: string | null }[] }>
export function restoreJob(jobId: string): Promise<{ restored: boolean; reason: string }>
export function fetchHistory(): Promise<{ ts: string; job_id: string; targets: Target[]; freed_cloud_bytes: number; freed_local_bytes: number }[]>
// storageView.ts (puro)
export interface Filters { client: string; state: StorageState | 'all'; minDays: number; location: 'all' | 'cloud' | 'local' }
export function filterItems(items: StorageItem[], f: Filters): StorageItem[]   // 'cloud' => cloud_bytes>0; 'local' => local_bytes>0
export function releasableBytes(items: StorageItem[], targets: Target[]): number // suma solo recommendation==='purge_now'
export function selectionBytes(items: StorageItem[], ids: Set<string>, targets: Target[]): number
export function formatBytes(b: number): string  // 'B','KB','MB','GB' con 1 decimal desde MB
export function defaultSort(items: StorageItem[]): StorageItem[]  // mayor (cloud+local) liberable primero, protegidas al final
```

- [ ] **Step 1: Write failing tests** en `storageView.test.ts`: `formatBytes(0)==='0 B'`, `(1536)==='2 KB'`... (valores exactos: `1048576→'1.0 MB'`, `1073741824→'1.00 GB'`); `filterItems` por cliente, estado, `minDays` (descarta `published_days` null o menor) y ubicación; `releasableBytes` ignora `wait/protected/review` y respeta `targets`; `selectionBytes` suma solo ids seleccionados según targets; `defaultSort` pone `protected` último y mayor peso primero.
- [ ] **Step 2: Run** `npm test -- src/lib/storageView.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implement** `storageView.ts` y `storageService.ts` (fetch con `AbortSignal.timeout(20000)`, errores propagan).
- [ ] **Step 4: Run** `npm test` → Expected: todo verde.
- [ ] **Step 5: Commit** `feat(storage): servicio y vista pura`.

### Task 5: Pestaña `StorageTab` + navegación (suite)

**Files:**
- Create: `src/components/admin/storage/StorageTab.tsx`
- Modify: `src/components/admin/AdminLayout.tsx` (tipo `AdminTab` + ítem en "Operaciones & Dev", ícono `HardDrive`), `src/pages/admin/AdminPanel.tsx` (montar con `isAdmin`; agregar `'storage'` a `ADMIN_ONLY_TABS`)

**Interfaces:**
- Consumes: Tarea 4 (`fetchInventory`, `purgeJobs`, `restoreJob`, `fetchHistory`, helpers de `storageView`), `usePresence('http://localhost:8000')` (`.connected`).

- [ ] **Step 1: Implement `StorageTab`:** sin motor conectado muestra aviso "Conectá el Motor para ver el almacenamiento" con enlace al tab `content_creator`; conectado: (a) resumen en 3 tarjetas planas (Nube R2 usado/límite, Este equipo, "Podés liberar X ahora" según targets elegidos); (b) filtros (cliente, estado, antigüedad ≥ N días, ubicación); (c) tabla ordenada con `defaultSort`: casilla (deshabilitada si `protected`), título + cliente/campaña, estado (badge de color), "hace N días", peso nube, peso local, recomendación (badge); (d) barra fija con selección: toggles "Nube" / "Este equipo", texto "Liberar N piezas · X MB" y botón; (e) modal de confirmación propio (nunca `window.confirm`) que lista piezas y MB, aclara "Este equipo va a la papelera 30 días; Nube se borra", y exige marcar "Sin usar" con advertencia reforzada si hay piezas `unused`; (f) tras purgar, toast con MB liberados y recarga; (g) sección plegable "Historial" y "Papelera" con botón "Restaurar" por pieza (`restoreJob`). Flags `available.*` false → aviso en la tarjeta correspondiente.
- [ ] **Step 2: Wire** navegación y montaje; título del tab "Almacenamiento".
- [ ] **Step 3: Verify** `npx tsc --noEmit -p .` sin errores; `npm test` verde; `npx vite build` OK.
- [ ] **Step 4: Commit** `feat(storage): pestaña Almacenamiento nativa`.

### Task 6: Retirar Almacenamiento del Studio y verificar (motor + suite)

**Files:**
- Modify: `src/web/static/index.html` (motor): ítem `data-view="almacenamiento"` del sidebar, `view-almacenamiento`, rama `viewId === 'almacenamiento'` de `switchMainView` (→ `switchMainView('campaigns')`), y funciones `renderAlmacenamiento`/`loadAlmacenamientoStudio`/`purgeAlmacenamientoJob` (retirar solo si ningún otro código las llama; si no, dejarlas inertes).

- [ ] **Step 1:** Aplicar los cortes (región chrome ≤ 25000; no tocar motion).
- [ ] **Step 2: Verify motor:** `node scripts/test_frontend_integrity.js` → Expected: "ALL FRONTEND INTEGRITY TESTS PASSED"; `.venv/bin/python -m pytest tests/test_frontend_integrity.py tests/test_archetype_motion_governance.py -q` → Expected: passed.
- [ ] **Step 3: Verify E2E manual:** con el motor arriba y `npm run dev`, abrir `/admin?tab=storage`: ver filas reales, filtrar, seleccionar una pieza `purge_now`, confirmar con "Este equipo", comprobar que `renders/` está en `storage/.trash/...` y que "Restaurar" lo devuelve. Reportar lo observado.
- [ ] **Step 4: Commit** `refactor(studio): retirar Almacenamiento (ahora en la suite)`.
