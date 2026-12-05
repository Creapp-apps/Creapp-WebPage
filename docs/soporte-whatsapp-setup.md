# Soporte por WhatsApp: puesta en marcha

Quién hace cada paso: **[USUARIO]** lo hacés vos a mano; **[CÓDIGO]** ya está resuelto en el repo.

## 1. Meta (WhatsApp Business Platform) [USUARIO]

- [ ] Tener una cuenta de negocio en Meta Business (business.facebook.com).
- [ ] Crear una app de tipo Business y agregar el producto WhatsApp.
- [ ] Agregar el número de soporte a la plataforma (Cloud API). El número **no puede seguir registrado en la app común de WhatsApp**: hay que darlo de baja ahí antes.
- [ ] Crear un usuario del sistema y generar un token **permanente** con permisos `whatsapp_business_messaging` y `whatsapp_business_management`. Ese valor va en `WHATSAPP_TOKEN`.
- [ ] Anotar el ID del número (Phone Number ID) para `WHATSAPP_PHONE_NUMBER_ID` y el App Secret de la app para `WHATSAPP_APP_SECRET`.
- [ ] Configurar el webhook: URL `https://<dominio>/api/support/whatsapp-webhook` y un verify token inventado por vos (el mismo que cargás en `WHATSAPP_VERIFY_TOKEN`).
- [ ] Suscribir el campo **`messages`** del webhook.

[CÓDIGO] El endpoint responde el desafío de verificación, valida la firma con el App Secret, descarta entregas duplicadas y arma los tickets.

## 2. Migraciones en Supabase [USUARIO]

Aplicar en este orden, en el SQL editor:

1. `20261205120000_support_tickets.sql`
2. `20261205130000_support_autonomy_kb.sql`
3. `20261205135000_support_messages_phone.sql`
4. `20261205140000_support_ai_runs.sql`

## 3. Variables en Vercel [USUARIO]

Nuevas: `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `GEMINI_API_KEY`.
Opcionales (modo sombra, apagado por defecto): `SUPPORT_SHADOW_ENABLED=true`, `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` (default `deepseek-flash`).
Privacidad: DeepSeek procesa en servidores en China. Solo se invoca si el interruptor está en `true`, hay clave y el cliente tiene `shadow_ok = true` en `support_client_settings`; nunca para números desconocidos. Su salida solo se graba en `support_ai_runs` y jamás afecta la respuesta al cliente.
Ya existentes (verificar): `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`.

Después de cargarlas, **redeploy** (las variables no se aplican a deploys ya hechos).

## 4. Vincular teléfonos con clientes [USUARIO, con la pantalla del código]

En el admin: Soporte, botón **Números vinculados**. Elegí cliente, escribí el teléfono y vinculá.

- Se guarda solo con dígitos y código de país, 8 a 15 dígitos (ej. `5491122334455`).
- Guardalo **exactamente como lo informa WhatsApp**. En Argentina los móviles pueden llegar con o sin el `9` (`549...` o `54...`). Si no sabés cuál, escribí desde ese teléfono: el primer ticket de un número desconocido muestra el teléfono tal cual llegó, para que lo copies.

## 5. Primeras preguntas frecuentes [USUARIO]

La tabla `support_kb` guarda texto **aprobado por el equipo** (`approved_by` es el usuario que lo aprobó). Las respuestas de nivel 3 usan **solo** estas entradas: sin entrada aprobada, no hay respuesta automática. `client_id` vacío = FAQ general de CreAPP. Cargá las primeras desde el SQL editor o el panel de tablas de Supabase.

## 6. Prueba manual [USUARIO]

> **Advertencia:** antes de vincular el número de un cliente, poné su autonomía en `borrador` desde Soporte → Números vinculados; por defecto (sin fila) el bot responde solo con `auto_datos_faq`.

Recomendación: arrancar cada cliente con autonomía **`borrador`** (la IA propone, el equipo envía) y subir solo cuando los borradores salgan bien.

- [ ] Reporte de texto: acuse inmediato, repregunta si falta información, ticket `nuevo`.
- [ ] Audio largo: se transcribe y aparece en el ticket.
- [ ] Solo una captura de pantalla (sin texto): recibe solo el acuse y se crea el ticket; el equipo ve la imagen después del silencio de 10 minutos.
- [ ] Número desconocido: ticket sin cliente, con el teléfono visible.
- [ ] Consulta de estado ("¿cuándo sale mi reel?"): respuesta con datos o borrador, según autonomía.
- [ ] Reporte de bug del software: **nunca** debe recibir respuesta automática.
- [ ] Entrega duplicada del mismo mensaje: un solo registro y una sola respuesta.
- [ ] Silencio de 10 minutos: el ticket pasa a `nuevo` y suena la campanita.
- [ ] "Enviar a consola": no ejecuta nada hasta que apretás Enter.

## Límites conocidos

- Ventana de 24 h de WhatsApp: pasado ese tiempo desde el último mensaje del cliente, solo se puede responder con plantillas.
- Todavía no hay plantillas aprobadas.
- El contexto de apps está vacío por ahora.
- Hay un solo ticket abierto por teléfono.
- La versión de la API de Meta tiene un valor por defecto `v21.0` en `waClient.ts`: verificar que siga vigente al hacer el alta.
