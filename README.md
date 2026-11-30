# LK ONE — Versión 1.16.0 (beta de transición SaaS)

Esta entrega conserva la aplicación funcional 1.13.7 y añade la base documental y de infraestructura para la migración a Cloudflare + Supabase + GitHub. **No debe considerarse todavía una SaaS multiempresa lista para producción**: la interfaz sigue utilizando el almacenamiento local/servidor opcional heredado hasta completar la integración de autenticación, aislamiento por tenant, persistencia remota y pruebas de seguridad.

## LK Appointments (React) · 1.16.0
1. Ejecuta `npm install` y `npm run dev`.
2. Abre `http://localhost:5173/index.html` para la aplicación principal y `http://localhost:5173/appointments.html` para la agenda React. Usa el mismo origen para compartir el almacenamiento local.
3. La agenda usa la misma clave local `lukaris-beta-v02` y conserva los datos de la beta anterior.
4. Los usuarios/equipo se gestionan en Configuración → Equipo de la aplicación principal.

## Abrir la beta actual
1. Descomprime el ZIP.
2. Abre `index.html` en un navegador moderno.
3. Los datos de esta modalidad se guardan en el navegador (`localStorage` + IndexedDB para adjuntos).
4. Exporta respaldos JSON desde Configuración.

También se conserva el servidor local opcional: `npm start`. No expongas ese servidor directamente a Internet.

## Conservación funcional
Se conservan CRM, agenda, clientes, servicios, ventas, inventario, operaciones, LK POS, permisos locales, dashboard configurable, selectores simplificados, automatizaciones locales y exportación de respaldos de la versión anterior. El cambio de versión y esquema no elimina registros existentes; la migración `core.migrate` sigue normalizando los datos antiguos.

## Infraestructura preparada
- `supabase/migrations/`: modelo inicial de organizaciones, membresías y estado JSON por organización, con Row Level Security (RLS).
- `wrangler.toml`: configuración inicial para Cloudflare Pages.
- `.env.example`: nombres de variables públicas que puede necesitar el frontend. Nunca coloques `service_role` ni secretos privados en el navegador.
- `docs/SAAS_MIGRATION.md`: pasos y bloqueos pendientes antes de activar producción.

## Estado real de esta versión
La infraestructura está **preparada como base**, pero no conectada a la aplicación. No se debe introducir información real de clientes ni abrir registros públicos hasta implementar y verificar: Supabase Auth, gestión de organizaciones, invitaciones, permisos en servidor, sincronización transaccional, almacenamiento privado, copias de seguridad y pruebas multi-tenant. La base SQL aplica RLS, pero no sustituye la integración de autenticación del cliente.

## Pruebas
```bash
npm test
```
Las pruebas Playwright de navegador se omiten si Playwright/Chromium no está instalado. El resultado de Node no certifica seguridad ni experiencia visual en todos los dispositivos.


## Estado de esta entrega 1.16.0

Esta versión actualiza la interfaz oscura Graphite y mejora la presentación del catálogo de LK POS. Conserva el motor local existente y el esquema de datos 10. No es todavía una versión SaaS de producción ni una migración React completa. Consulta `ESTADO_FUNCIONAL_1.16.md` y `PRECIOS_LUKARIS_1.16.md` antes de desplegar o comercializar.


## Compilación 1.16.0
`npm run build` genera el sitio estático multipágina en `dist/`. Cloudflare Pages debe publicar `dist/` (configurado en `wrangler.toml`). `npm start` sigue siendo el servidor local heredado y no compila ni sirve la interfaz React nueva.
