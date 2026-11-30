# LK ONE · Arquitectura objetivo Cloudflare + Supabase

## Diseño objetivo
- Cloudflare Pages: entrega de frontend estático y dominio/HTTPS.
- Supabase Auth: identidad, sesiones y recuperación de cuenta.
- Supabase Postgres: organizaciones, membresías y datos de cada tenant.
- Supabase Storage: adjuntos privados por organización.
- Cloudflare Workers: endpoints/cron/webhooks que requieran secretos y tareas server-side.
- GitHub Actions: CI, lint y pruebas.

## Modelo de aislamiento
Cada negocio opera como `organization`. Un usuario accede a una organización mediante `organization_members`. La tabla `organization_state` contiene inicialmente un documento JSONB completo por organización para facilitar la primera migración desde el modelo local. RLS verifica membresía activa usando `auth.uid()`. Evolución recomendada: normalizar tablas críticas (clientes, citas, ventas, productos, inventario, pagos) después de completar el primer corte de sincronización.

## Despliegue de Pages
1. Subir el repositorio a GitHub.
2. En Cloudflare, crear Pages desde el repositorio.
3. Para esta app estática, establecer directorio de salida `.` y no ejecutar build.
4. Configurar dominio y HTTPS.
5. No considerar el sitio listo para usuarios reales hasta integrar Supabase Auth y reemplazar el almacenamiento local.

## Supabase
1. Crear proyecto y aplicar `supabase/migrations/20261118000100_initial_multitenant.sql`.
2. Verificar RLS con dos usuarios y dos organizaciones.
3. Configurar Auth (confirmación de email, recuperación, límites y políticas).
4. Implementar en la app el flujo de organización activa y Store remoto con token de sesión.
5. Configurar Storage privado y políticas por organización.

## Variables y secretos
La URL y la anon/publishable key son identificadores públicos y pueden estar en el cliente si RLS está correctamente configurado. `service_role`, claves secretas y tokens de proveedores solo deben residir en Cloudflare Worker Secrets o entornos server-side. Nunca en el ZIP público ni en `localStorage`.

## Contrato de datos inicial
`organization_state.data` guarda un objeto JSON de LK ONE. `revision` incrementa en cada escritura; la app deberá usar actualización condicional (`WHERE revision = expected_revision`) para evitar pisar cambios concurrentes. En conflicto, recargar y reconciliar; nunca sobrescribir silenciosamente.

## Requisitos de salida a producción
- Auth real y onboarding de empresa.
- Control de permisos en backend, no solo ocultar botones.
- Pruebas automatizadas de RLS para lectura/escritura cruzada.
- Migración con exportación previa, importación idempotente y reconciliación.
- Backups automáticos, restauración ensayada y política de retención.
- Rate limits, logs, alertas y revisión de privacidad.
- Pruebas Playwright de flujos completos y móvil.
