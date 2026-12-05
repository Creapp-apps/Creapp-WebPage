# Seguimiento nativo de campañas (reemplaza el uso diario del Studio)

## Intención
El único uso real del Content Studio es mirar en tiempo real cómo avanza una campaña: por qué día va y qué pieza se sube. Esa vista debe vivir en la suite (misma estética, sin app dentro de app) y mostrar solo lo que está en Supabase (`scheduled_posts` + tracker): es lo único que realmente se programa.

## Metas
- Abrir la suite y ver, sin conectar IA ni terminal, el estado vivo de la campaña de un cliente.
- Una franja de pulso por campaña: "Día N de M", próxima pieza que se sube (cuándo), última publicada, piezas con error o trabadas.
- Elegir cliente con un selector en la cabecera de Campañas de Contenido; entra directo a su campaña vigente (calendario).
- El tab "Creador de Contenidos" pasa a "Motor": solo conectar la IA y abrir bibliotecas (motion, prompts, specs, radar, almacenamiento).

## No-metas
- No se muestran borradores locales del motor (decisión: Supabase es la única verdad).
- No se reescribe el Studio ni se tocan sus bibliotecas; solo se reubica su acceso.
- No hay acciones destructivas nuevas (publicar/cancelar siguen en Lanzamientos).

## Anti-metas
- Un segundo dashboard "Inicio". Si la franja duplica el Dashboard "Hoy", está mal.

## Enfoque elegido (de 3 evaluados)
1. **Seguimiento nativo, Studio de fondo** (elegido). 2. Studio adelgazado en iframe: más rápido pero sigue siendo app dentro de app. 3. Nativo + borradores locales: descartado por la decisión de arriba.

## Diseño
- `lib/campaignPulse.ts` (puro, con test): `campaignPulse(campaign, scheduled, now)` → `{ day, totalDays, next, lastPublished, errors[], stuck[] }`. Día N/M desde el mes de la campaña (live: desde la primera/última `publishAt`).
- `ContentCampaignsTab`: selector de cliente visible arriba; al elegir cliente (o al entrar con uno solo) abre su campaña vigente en vista Calendario; `CampaignPulseStrip` sobre el calendario. Se mantiene el listado general como "Todas".
- `AdminLayout`: `content_creator` → label "Motor", movido a Recursos; fuera de la sección principal de trabajo. El `studioMode` full-bleed se conserva para ese tab.
- `ContentCreatorTab`: sin cambios funcionales.
- Realtime ya resuelto por `subscribeTracker` (se reusa); countdown con el tick de 60 s existente.

## A cargo del implementador
Cálculo exacto de "día N de M" para campañas sin mes (live), textos, orden de estados.
