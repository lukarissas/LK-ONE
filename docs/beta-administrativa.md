# LK ONE 1.17.1 — beta administrativa

Decisión del 30 de noviembre de 2026: acceso exclusivo owner/admin. Mantener gestión de empleados, agenda y catálogo. PIN y Google OAuth aplazados al 7–13 de diciembre. No habilitar Edge PIN ni modificar producción. La restricción de interfaz no sustituye las políticas RLS: verificar bloqueo de roles no administrativos en backend antes de certificar. Pendientes: auditoría de dependencias, pruebas funcionales y visuales, Notion.

## Candidata de lanzamiento con PIN

El acceso por correo y contraseña continúa para propietario y administración. Recepción y profesionales ingresan con el identificador que entrega el propietario y un PIN de seis dígitos. La sesión de PIN permite operar durante ocho horas. Cambiar o revocar el PIN, desactivar la cuenta o cambiar su rol retira el acceso.

1. En Supabase Auth de staging, verifica que el empleado tenga una cuenta con correo confirmado y una membresía activa en una sola empresa.
2. En LK ONE, el propietario abre **Accesos y permisos**, elige **Profesional** o **Recepción**, vincula la cuenta con el registro de empleado y su sucursal, y asigna el PIN.
3. El empleado abre **PIN de empleado** y pega el identificador completo. Comparte ambos datos por un canal privado.
4. Verifica que el profesional vea exclusivamente su agenda y que recepción acceda al CRM y agenda de sus sucursales asignadas.

La función `employee-pin-login` de Supabase es el punto de ingreso antes de que exista sesión. Verifica el PIN en la base de datos, aplica los límites de intentos y registra la sesión antes de devolverla al navegador. El proyecto y los orígenes permitidos están limitados a staging. La migración `employee_pin_sessions.sql` se aplica después de las migraciones de validación de PIN.

Antes del despliegue definitivo, verificar un inicio de sesión real con PIN de cada rol y el rechazo después de revocarlo, confirmar cierre de sesión con las cuentas administrativas, y preparar la configuración y migraciones del proyecto de producción. Google sigue aplazado. Caja, ventas e inventario tienen vistas de consulta en staging.
