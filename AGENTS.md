# Reglas del portal y la suite CreAPP

Recopiladas el 2026-12-25 desde notas de trabajo. Verificar contra el código antes de asumir que un pendiente sigue abierto.

## Acceso y seguridad
- Sin rol leído de la base, los guards devuelven `unverified`. Nunca asumir un rol de equipo por defecto; el último recurso es `client`.
- `isDefaultAdminEmail` acepta solo casillas exactas, nunca `admin@*`. El rol de `user_profiles` manda sobre el email.
- Admin/equipo (`/admin/login`) y cliente (`/portal/login`) son sesiones separadas: un botón nunca mezcla las dos.
- Pendiente al 2026-11-24 (del usuario): migración RLS y desactivar el registro público.
- El miembro no puede hacer `select` sobre `clients` (lee `client_public`): una policy RLS con subquery a `clients` necesita `SECURITY DEFINER`. Probar con un usuario `client`, no con service_role.
- En `scheduled_posts`, `client_id` es el slug, no el uuid.

## Contenido del cliente
- El violeta de CreAPP es solo para el chrome de agencia; el contenido del cliente usa su propio acento.
- «Publicado» solo si de verdad se publicó; una pieza pasada sin publicar es «En proceso».
- Publicar o programar no sube la pieza al portal: hace falta el push desde el motor.

## Código y deploy
- Toda función TS en `/api` importa con extensión `.js`; los tests corren con `tsx`.
- `push` a `main` despliega a producción: pedir OK.
- El SQL Editor de Supabase puede truncar líneas largas al pegar migraciones.

## Suite desktop
- `main.mjs` y `preload.mjs` quedan congelados en el `.app`: cambiarlos exige `npm run dist`. El renderer se reconstruye en cada arranque.
- El preload solo se recarga con salida total de la app (Cmd+Q).
- No anunciar `kittyKeyboard` en la terminal embebida: deja a Claude sin teclado.
- Build de node-pty: usar python3.11 (`desktop/.npmrc`).
