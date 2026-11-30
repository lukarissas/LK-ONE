# LK ONE 1.14.0 · Estado y pendientes de producción

## Ya conservado
- CRM, clientes, servicios, agenda, ventas, inventario, operaciones y adjuntos.
- LK POS, mesas, comandas, cocina, pagos, caja, inventario y reportes existentes.
- Dashboard configurable, selectores simplificados, preferencias, roles y permisos locales.
- Migraciones de datos y respaldos JSON.

## Infraestructura añadida, todavía no conectada
- Cloudflare Pages: configuración de despliegue estático.
- Supabase: esquema inicial de organizaciones, membresías y estado JSON por tenant con RLS.
- GitHub: se conserva workflow CI.

## Bloqueadores antes de producción
1. Implementar Supabase Auth (registro, inicio/cierre de sesión, recuperación, confirmación de correo y sesiones).
2. Sustituir autenticación local como autoridad por identidad verificada en servidor.
3. Crear onboarding y CRUD de organizaciones, miembros, invitaciones y roles.
4. Integrar Store con Supabase y control optimista de revisiones; manejar conflictos, reintentos y sincronización multi-dispositivo.
5. Migrar adjuntos a Supabase Storage privado con políticas por organización y URLs firmadas.
6. Asegurar que cada consulta/operación esté limitada por tenant; probar acceso cruzado con dos organizaciones y usuarios.
7. Añadir backups automáticos, retención, restauración y observabilidad.
8. Añadir pruebas Playwright, pruebas de RLS y pruebas de concurrencia.
9. Implementar suscripciones/pagos solo con proveedor y webhooks verificados.
10. Conectar WhatsApp Business Platform, cron/tareas y webhooks cuando se disponga de credenciales.

## Seguridad
- No publicar el servidor `server.js` heredado como backend de Internet: no implementa autenticación SaaS ni aislamiento multi-tenant.
- Nunca incluir Supabase `service_role`, claves privadas ni secretos de proveedor en variables `VITE_*` o en archivos servidos al navegador.
- Las políticas RLS requieren que el usuario esté autenticado y sea miembro activo de la organización.
- El SQL inicial es un punto de partida que debe probarse en un proyecto Supabase real antes de cargar datos.


## Estado añadido en 1.16.0
- LK Appointments React está disponible como experiencia multipágina local.
- Su almacenamiento comparte `lukaris-beta-v02` con la app principal cuando ambas se abren bajo el mismo origen.
- La pantalla React no sustituye aún toda la interfaz heredada ni habilita sincronización multiusuario.
- WhatsApp Business API, webhooks y tareas programadas siguen pendientes de credenciales, backend seguro y proveedor.
- Para comercializar citas con un spa en operación real: probar agenda, empleados, buffers y concurrencia; después completar Auth/RLS y persistencia remota.
