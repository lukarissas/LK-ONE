# LK ONE 1.16.0 · Resumen de cambios

## Objetivo
Añadir una primera experiencia React especializada en citas para spas, estética y negocios de servicios, manteniendo intacta la aplicación anterior.

## Archivos nuevos
- `appointments.html`: punto de entrada de la agenda React.
- `src/appointments.jsx`: interfaz y comportamiento de agenda, clientes, servicios y equipo.
- `src/appointments.css`: estilos adaptables a móvil y escritorio.
- `vite.config.js`: compilación multipágina.

## Archivos modificados
- `package.json`: versión 1.16.0, dependencias React/React DOM/Vite y comandos de desarrollo/compilación.
- `core.js`: versión 1.16.0, esquema 11, normalización de buffers y detección de conflictos considerando preparación antes/después.
- `index.html`: acceso directo a LK Appointments y versión visible.
- `app.js`: comentario de versión.
- `wrangler.toml`: publicación desde `dist/`.
- `README.md`, `CHANGELOG.md`, `PENDIENTES.md`, `RESUMEN_TECNICO.md`, `ESTADO_FUNCIONAL_1.16.md`: documentación de alcance y límites.
- `tests/core.test.js`, `tests/pos.test.js`: actualización de esquema y prueba de buffers.

## Comportamiento
- Los servicios pueden configurar duración, preparación previa y limpieza posterior.
- La reserva automática busca un profesional elegible, considera jornada, pausas, vacaciones, cierre y citas existentes, y equilibra la carga diaria.
- Los datos se comparten con la app anterior a través de `lukaris-beta-v02` si ambas páginas se abren en el mismo origen.
- La versión heredada permanece disponible; no se reemplaza todo el producto por React en esta entrega.

## No incluido / no simulado
WhatsApp Business API, recordatorios automáticos en segundo plano, portal público, salas/equipos como recursos reservables, pagos, autenticación SaaS, persistencia remota y sincronización multiusuario.

## Pruebas
`npm test`: 53 pruebas aprobadas, 9 omitidas por dependencias de navegador opcionales. No se ejecutó la compilación Vite porque la descarga de dependencias no pudo completarse en este entorno; ejecutar `npm install` y `npm run build` antes de desplegar.
