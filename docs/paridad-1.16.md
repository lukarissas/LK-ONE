# Paridad funcional LK ONE 1.16 → 1.17.1

Referencia: main 1.16, index.html, app.js, core.js, pos-core.js, automation-core.js. Mantener React y Supabase staging; no ejecutar persistencia legacy ni modificar main/OAuth.

| Área | Criterio de aceptación pendiente |
|---|---|
| CRM | historial, adjuntos, búsqueda completa |
| Workforce | asignación empleado-servicio, horarios, ausencias |
| Agenda | disponibilidad, creación, reprogramación, conflictos, profesional preferido |
| Comercial | cotizaciones y conversión |
| Finanzas | ventas, pagos, anulaciones |
| Inventario | productos, movimientos, mermas |
| Operaciones | órdenes y estados |
| POS | mesas, reservas, meseros, menú, recetas, comandas, estaciones, descuentos, propinas, pagos, división, traslado, unión, devoluciones |
| Caja | apertura, movimientos, arqueo, cierre |
| Automatizaciones | recordatorios, respuestas, liberación y asignación |
| Reportes | métricas reales |
| Configuración | preferencias, permisos, apariencia |

Cada módulo requiere pruebas de persistencia, aislamiento RLS, permisos, móvil y escritorio antes de declararse completo. Tablas employee_services, employee_schedules y employee_time_off verificadas en staging; UI pendiente.

## Flujos conectados en staging

- CRM, servicios, profesionales, agenda, PIN y gestión de accesos tienen pantallas React conectadas.
- Inventario permite crear productos y registrar entrada, salida, ajuste y merma. Supabase guarda movimiento y existencia en la misma transacción.
- Ventas permite una línea de producto o un concepto libre, con pago inicial opcional y abonos posteriores. El servidor calcula el total del producto, descuenta stock y registra el pago de manera atómica.
- Caja permite alta, apertura y cierre con arqueo. Los abonos en efectivo requieren un turno abierto de la misma sucursal y se incluyen en el efectivo esperado.
- Órdenes permite crear un encargo y editar su estado operativo.
- Cotizaciones permite registrar vigencia y convertir a venta una sola vez. Las ventas sin pagos se pueden anular y reponer stock. Reportes agrupa ventas, cobros y saldos por sucursal, fecha y moneda.
- LK POS permite crear mesas, abrir cuentas de mesa, para llevar o domicilio, agregar productos, preparar, marcar lista, cancelar y cobrar una sola vez. El cierre registra venta, pago y movimiento de stock en la misma transacción.
- Los nuevos flujos están disponibles para propietario y administración. Mantener los módulos locales de referencia sin cambios. Quedan pendientes estaciones de cocina, reservas, división y traslado de cuentas, devoluciones y reversión de pagos, adjuntos, automatizaciones y reportes adicionales y paridad completa.
