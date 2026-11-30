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
