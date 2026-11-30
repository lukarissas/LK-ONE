# LK ONE 1.16.0 · Estado de la entrega

## Incluido en esta actualización
- Nueva identidad visual Graphite oscura por defecto, con superficies negras, acento violeta, bordes más redondeados y tipografía moderna basada en Inter/system fallbacks.
- Selector de apariencia actualizado con tema Graphite.
- Catálogo de LK POS con tarjetas visuales, estado de disponibilidad y campo opcional para URL de fotografía por producto.
- La cuadrícula del pedido presenta el resumen/cuenta en el panel izquierdo y el catálogo a la derecha en escritorio, siguiendo la referencia visual.
- Conservación de `SCHEMA_VERSION = 10` y de la clave local `lukaris-beta-v02` para no romper los datos previos.
- Catálogo de precios de referencia actualizado: Professional US$70 y Enterprise US$120.

## Funciones heredadas que siguen disponibles (sujetas a pruebas de navegador)
- LK POS: cuentas, mesas, para llevar, domicilio, catálogo, recetas, inventario, caja, pagos, cocina, reportes, anulaciones y reembolsos según permisos.
- LK ORDER: flujo de pedidos por los tipos de cuenta/orden que ya soporta LK POS; los estados de preparación y entrega se reflejan en cocina.
- Automatizaciones locales y cola de mensajes manuales.

## No declarar como producción
- React: esta entrega todavía conserva la interfaz vanilla JS original. La migración React no está completada; requiere una fase separada con migración gradual de pantallas y pruebas de regresión.
- Supabase Auth, onboarding seguro, sincronización SaaS remota, aislamiento multiempresa/RLS probado en ejecución y Storage privado.
- Pasarela de pagos, suscripciones, trials automáticos y facturación.
- Envío automático de WhatsApp Business API; los mensajes existentes se preparan para envío manual.
- Integraciones de facturación electrónica y conectores externos universales.

## Validación
Ejecutar `npm test` en Node.js 18 o superior. Las pruebas de navegador omitidas requieren instalar Playwright y Chromium. No desplegar `server.js` como SaaS público: es servidor local de transición sin autenticación multiempresa de producción.
