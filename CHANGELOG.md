# Changelog

## [1.14.0] - 2026-11-18
### Conservación y auditoría
- Se toma el ZIP simplificado 1.13.7 como base y se conservan sus módulos y pruebas.
- Se mantiene la compatibilidad de migración de datos; el esquema local avanza de 9 a 10 sin descartar colecciones existentes.
- Se añade documentación explícita del estado de transición y de los límites que impiden considerar la beta una SaaS de producción.

### Base de infraestructura
- Se añade configuración inicial de Cloudflare Pages.
- Se añade migración SQL inicial de Supabase para organizaciones, membresías y estado JSON por organización con RLS.
- Se documenta la arquitectura objetivo, la secuencia de integración y los controles previos a producción.

### Pendiente y no simulado
- Supabase Auth aún no está conectado a la pantalla de inicio de sesión.
- La aplicación aún no guarda/lee el estado desde Supabase; conserva modo local y servidor opcional.
- No hay todavía aislamiento multiempresa verificado de punta a punta, invitaciones, pagos, WhatsApp API ni tareas en segundo plano.
- No se declara listo el despliegue comercial ni se simula una conexión real.

## [1.13.7] - 2026-11-11
- Se conserva la interfaz simplificada, Dashboard configurable, selectores unificados, CRM, agenda, inventario, operaciones y LK POS de la beta anterior.
