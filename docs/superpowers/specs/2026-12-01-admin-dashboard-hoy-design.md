# Dashboard "Hoy" de la agencia — diseño

Fecha: 2026-12-01. Estado: pendiente de aprobación.

## Intención y por qué

Al abrir la Desktop Suite cada mañana, el dueño quiere saber de un pantallazo si la agencia está bien: cuándo se publica la próxima pieza y de qué cliente, y si alguna campaña tiene un problema. Hoy `DashboardTab` es un panel de ventas (pipeline, MRR, win rate, embudo de 8 etapas) que no responde esa pregunta, y con pocos datos muestra mucho cero.

## Objetivos

- Tablero de clientes con semáforo: una fila por cliente activo, con la próxima publicación y el motivo de cualquier problema.
- Un resumen superior: salud del cron y próxima publicación de toda la agencia.
- Los errores se ven en el chip del cliente. Solo se muestran; no hay botones que reintenten, publiquen o cancelen.
- Las ventas (pipeline, MRR) pasan a una franja chica secundaria.

## No-objetivos

- Ninguna acción que escriba o publique desde el dashboard. Reintentar o reprogramar sigue en Lanzamientos.
- Sin migración SQL ni cambios de backend.
- No se toca la pestaña Pipeline ni sus datos. El embudo de 8 etapas sale del dashboard.

## Anti-objetivos (sería un fracaso aunque funcione)

- Un semáforo que marque rojo por falsos positivos (por ejemplo, una pieza `queued` con fecha lejana que está sana). Ya existe `isStuck` que lo evita: se reutiliza tal cual.
- Una pantalla vacía o llena de ceros cuando no hay datos.

## Enfoques considerados

- **A (elegido):** todo en el frontend con una función pura `buildClientHealth()`, sin tocar Supabase ni el backend.
- B: vista o función SQL con el resumen calculado. Descartado: duplica en SQL la lógica de salud que ya está en TypeScript y exige correr una migración.
- C: híbrido. Se pasa a B solo si A se vuelve lento, cosa que no se espera a esta escala.

## Diseño

### Fuentes de datos (ya existen, solo lectura)

- `getLaunchesOverview()` devuelve, por pieza: `clientName`, `status`, `scheduledAt`, `errorMessage`, `stuck`, más las corridas del cron. Cubre publicaciones, errores y salud del cron.
- `getTrackerOverview()` devuelve, por cliente, campañas activas y conteos de piezas aprobadas, con cambios pedidos y sin revisar.
- El pipeline y las finanzas siguen llegando como hoy por props y `getFinancialMetrics`.
- Se actualiza con `subscribeLaunches` y `subscribeTracker`, que ya existen.

### Función pura `buildClientHealth` (nuevo `src/lib/dashboardHoy.ts`, con tests)

Entrada: piezas de lanzamientos, clientes del tracker, estado del cron y `now`. Salida: una lista de clientes con `{ nombre, semáforo, motivos[], próximaPublicación, campañaActiva, conteos }`.

Reglas del semáforo:

- **Rojo:** una pieza con `status = error`, una pieza `stuck`, o el cron en estado `down`/`error`. Los `motivos` nombran la pieza y el `errorMessage`.
- **Amarillo:** piezas pendientes de aprobación o con cambios pedidos, o una publicación en menos de 24 h sin portada o caption.
- **Verde:** todo en orden.
- **Gris:** sin nada programado ni campaña activa. Va en una sección plegada al final.

El estado del cron `stale` también se muestra en el resumen superior, pero un `stale` no pinta de rojo a todos los clientes; el rojo por cron caído aplica solo a los que tienen piezas programadas.

Orden: rojo primero, luego amarillo, luego verde, y dentro de cada grupo el que publica antes. La "próxima publicación" de un cliente es la pieza con `scheduledAt` futuro más cercano y estado no terminal (`queued`, `containerizing`, `ready`, `publishing`).

### Cliente activo

Cliente con una campaña activa que tenga piezas programadas o en revisión. El resto va a una sección plegada.

### UI (`DashboardTab.tsx`)

1. Franja de estado: cron (ok / atrasado / caído, hace cuánto corrió), cantidad de clientes con error.
2. Bloque "Próxima publicación de la agencia": cliente, pieza, plataforma, hora y cuenta regresiva.
3. Lista de clientes ordenada como arriba, cada chip con semáforo, campaña activa y progreso (por ejemplo 11/20 piezas), próxima publicación y el motivo si es rojo o amarillo.
4. Franja secundaria chica: pipeline y MRR (los KPIs existentes, sin el embudo de 8 etapas).
5. Sección plegada: clientes sin actividad.

Se respetan el estilo visual actual (oscuro, violeta) y los componentes existentes. Los vendedores no admin siguen viendo sus KPIs de ventas como hoy.

### Errores y estados vacíos

- Si falla una de las dos fuentes, se muestra lo que se pudo leer y un aviso discreto. No se tumba la pantalla (mismo criterio que `healthErrors` en lanzamientos).
- Sin clientes activos: estado vacío con texto, sin ceros.

### Pruebas

Tests unitarios de `buildClientHealth` en `src/lib/dashboardHoy.test.ts`: error, trabada, cron caído, pendientes, próxima pieza correcta, orden, cliente sin actividad. Se corre el suite existente antes de dar por terminado.

## Decisiones mías para revisar

- Umbral de amarillo por publicación inminente: 24 h.
- Los chips muestran como máximo 2 motivos, con "+N más".
- El token de Meta no entra en la primera versión (hoy su chequeo vive del lado del servidor); se puede sumar después.
- El dashboard de vendedores no admin no cambia.

## Queda para el implementador

Los detalles de layout y animación, nombres de componentes y el texto exacto de los motivos.
