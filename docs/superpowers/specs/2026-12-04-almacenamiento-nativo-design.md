# Almacenamiento nativo (nube R2 + este equipo)

## Intención
Hoy "Almacenamiento" (Studio) muestra el uso de R2 y una lista plana de piezas publicadas con un botón por pieza, sin título, tamaño ni fecha, y solo libera la nube. Se quiere una pestaña nativa de la suite para ver y liberar espacio con criterio, tanto en la nube (R2) como en el disco local, sabiendo qué se publicó, cuándo, y qué nunca se usó.

## Metas
- Una fila por pieza con: título, cliente, campaña, tipo, estado, fecha, peso en nube, peso local, recomendación.
- Estados (verdad = Supabase `scheduled_posts` + recibo local): **Publicada** (hace N días), **Programada/en cola** (protegida), **Con error**, **Sin usar** (renderizada, nunca programada).
- Recomendación: **Purgable ya** (publicada hace ≥ 14 días), **Esperar** (publicada hace < 14 días), **Protegida** (programada o en cola), **Revisar** (sin usar o con error: nunca se sugiere borrar solo).
- Filtros por cliente, estado, antigüedad y ubicación; selección múltiple; "Liberar N piezas · X MB" con confirmación y elección de qué liberar (nube, este equipo o ambas).
- Resumen arriba: uso de R2 (barra existente), disco local, y "Podés liberar X ahora".
- Lo local va a una papelera recuperable 30 días; lo de la nube se borra directo (se regenera re-renderizando).
- Historial de lo purgado (fecha, pieza, MB, ubicación).

## No-metas
- No se toca `src/remotion/public`, el material original de clientes (`storage/clients/**/_sdr`, `.mov` fuente), specs, `client_profile.json` ni música.
- No hay purga automática ni programada en esta versión.
- No se purga `storage/clients/**` en esta versión (solo se muestra su tamaño como "material de clientes, protegido").

## Anti-metas
- Borrar algo que el cron de publicación todavía necesita (pieza programada o en cola).
- Borrar una fuente irrecuperable por confundirla con un render.

## Restricciones
- El motor (`:8000`) es el único que ve el disco y R2; la pestaña solo funciona con el motor conectado (🟢) y lo dice si no.
- Publicada = recibo local o `scheduled_posts.status='published'` (ya implementado en `storage_admin.is_published`).
- Borrar exige confirmación explícita (`confirm=true`), por pieza validada de nuevo en el servidor (el cliente no decide qué es purgable).

## Enfoques (de 2 evaluados)
1. Mejorar la pantalla del Studio: rápido, pero estética vieja y en un lugar que ya no se visita.
2. **Pestaña nativa en la suite + endpoint nuevo del motor (elegido).** Misma estética de la suite, y la tabla y filtros viven donde se trabaja.

## Diseño
**Motor** (`src/core/storage_admin.py`, `src/web/app.py`):
- `storage_inventory() -> list[dict]`: por cada `storage/jobs/<job_id>`: título (de `script_master.json`/`publish_copy.json`), `client_id`, `campaign_id`, tipo, `local_bytes` (solo `renders/`+`assets/`), `cloud_bytes` (suma de objetos R2 bajo el prefijo público de la pieza), estado y fecha de `scheduled_posts_schedule()` (+ recibo local), `recommendation`.
- `recommend(state, days_since_published) -> str` (pura, testeada).
- `GET /api/storage/inventory` (nunca 500; listas vacías si falla Supabase/R2, con `available` por fuente).
- `POST /api/storage/purge` se amplía: `targets: ["cloud","local"]`; re-valida servidor: solo `published` (o `Sin usar` con confirmación reforzada); local → mover `renders/` a `storage/.trash/<job_id>/<timestamp>/`; devuelve bytes liberados por ubicación.
- `POST /api/storage/restore` (papelera) y limpieza de papelera > 30 días al listar.
- `storage/purge_history.json` (append atómico).

**Suite**:
- `src/lib/storageService.ts` (fetch al motor, tipos), `src/lib/storageView.ts` (filtros, totales, "liberable ahora", puros y testeados).
- `src/components/admin/storage/StorageTab.tsx` (+ pequeños componentes de resumen, tabla, barra de acciones, modal de confirmación).
- `AdminLayout`: nuevo tab `storage` ("Almacenamiento", admin) en Operaciones & Dev; `AdminPanel` lo monta; uso de `usePresence` para el estado del motor.
- Se retira "Almacenamiento" del sidebar y la vista del Studio.

## A cargo del implementador
Tamaños de columnas, orden por defecto (mayor peso liberable primero), textos de la confirmación, nombre exacto de la carpeta de papelera, forma de leer el título.
