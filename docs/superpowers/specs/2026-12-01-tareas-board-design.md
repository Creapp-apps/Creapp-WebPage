# Tab "Tareas": tablero de post-its compartido (diseño)

Fecha: 2026-12-01. Estado: pendiente de aprobación.

## Intención y por qué
Seba y Facu necesitan un tablero de quehaceres diarios compartido. Cuando llega un reporte de cliente, una idea o un comentario, se anota desde el celular en segundos. Después, en la desktop (dashboard del admin), se ve todo lo cargado y se ejecuta. Lo que se completa se arrastra a "Hecho" y desaparece del tablero. Lo que queda sin hacer sigue en su columna.

## Objetivos
- Tab nuevo "Tareas" en el admin, con post-its que se arrastran entre columnas de forma fluida, moderna y didáctica.
- Captura rápida desde el celular: abrir la web instalada, escribir una línea, enviar.
- Un solo tablero compartido entre los dos, con cambios en vivo (Supabase realtime).
- Las tareas no tienen que ser de clientes. Pueden ser de cualquier asunto.

## No objetivos
- No es un gestor de proyectos: no hay subtareas, fechas de entrega ni asignación por ahora.
- No hay bot de Telegram/WhatsApp ni página de captura aparte (se pueden sumar después).
- No se toca el Pipeline CRM (kanban de leads). Es otro módulo.

## Anti-objetivos (fracaso aunque "funcione")
- Perder una tarea por un arrastre accidental.
- Que en el celular cargar una tarea lleve más de 2 toques y una línea de texto.
- Que se sienta como un kanban corporativo genérico: tiene que sentirse como post-its.

## Aprobado por el usuario
- Web instalable (PWA) como forma de captura desde el celular. Ya existe `manifest.webmanifest`; se verifica que instale bien y que el tab sea usable en móvil.
- Tareas sin cliente obligatorio.
- Tablero único compartido entre Seba y Facu.
- Completar = arrastrar a "Hecho" y desaparece.

## Decisiones mías (a validar)
1. **Hecho = borrar de verdad (decisión del usuario).** Al soltar en "Hecho" la tarea se elimina de la base (DELETE), con confeti. Sin historial ni archivo. Red de seguridad mínima: un "Deshacer" de unos segundos que la reinserta, para cubrir arrastres accidentales; pasado ese tiempo no se puede recuperar. Los campos `completed_at` y `completed_by` ya no existen.
2. **Columnas:** Pendiente, En curso, Hecho. Una cuarta "Para revisar" solo si se pide.
3. **Campos del post-it:** texto (obligatorio), color/prioridad, quién lo cargó, nota larga opcional, etiqueta opcional (cliente u otro tema, texto libre).
4. **Didáctico:** el primer ingreso muestra 2 post-its de ejemplo que explican cómo usar el tablero, se pueden descartar. Al agarrar un post-it se inclina y se eleva; la columna destino se ilumina.

## Enfoques considerados
- **A. Tab del admin como PWA (elegido).** Mismo tab en celular y desktop, con campo de captura rápida al tope. Lo más simple y reutiliza login, Supabase y realtime.
- B. Página mínima de captura aparte. Más rápida al anotar, pero es una pantalla extra que mantener. Se puede sumar después.
- C. Bot de Telegram/WhatsApp. Captura más rápida, pero suma un servicio externo y mucho más trabajo.

## Cómo (resumen)
- Tabla `public.tasks` en Supabase (`yjrqpjlzyxivwpfcatvt`): `id`, `title`, `note`, `status` (`todo` | `doing` | `done`), `color`, `tag`, `position` (orden dentro de la columna), `created_by`, `created_at`, `completed_at`, `completed_by`. RLS para el equipo (`admin` y `vendedor`, igual que `leads`). Realtime activado.
- `tasksService.ts` con el patrón de los otros módulos: `supabase.from()` async, mappers camel/snake y `subscribeTasks`.
- `TasksTab.tsx` nuevo en `src/components/admin/`, registrado en `AdminLayout` junto a los demás tabs. Navegación inferior en móvil también.
- Drag & drop con `@dnd-kit` (nueva dependencia) y animaciones con framer-motion (ya instalado). Funciona con mouse y con toque, con reordenado dentro de la columna.
- Estilo: tokens del admin (fondo `#070709`, violeta `#A855F7`).

## Para el constructor
- Resolver el orden (`position`) sin colisiones cuando dos personas mueven a la vez.
- Verificar que el arrastre por toque en el celular no choque con el scroll de la página.
- Confirmar que el tab convive con el trabajo pendiente en `DashboardTab.tsx` y `AdminLayout.tsx` (hay cambios sin commitear en el repo y un diseño "hoy" del mismo día).
- Verificación al terminar: `tsc --noEmit` en 0 errores y prueba en navegador con dos ventanas (persistencia y realtime).
- La migración SQL se corre aparte, con líneas cortas (el SQL Editor de Supabase trunca líneas largas al pegar).
