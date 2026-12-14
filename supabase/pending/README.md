# LK ONE 1.17 — Staging CRM (migración aplicada en el proyecto independiente)

- Proyecto de pruebas confirmado: `LK-ONE-STAGING` (`svyszbhdrvtgwvljmyhk`). `LK-ONE` (`uedkvnmxkmyoarknrvxf`) está reservado para futura producción: no ejecutar cambios ni migraciones allí.
- El 30 de noviembre de 2026 se aplicaron exclusivamente en staging: `lk_one_foundation_access`, `lk_one_core_operations_initial` y `lk_one_crm_staging`. La aplicación de migraciones alojadas es una operación independiente del despliegue de React.
- Las 15 tablas públicas tienen RLS activado. El módulo `customers` contempla acceso de lectura, inserción y actualización por roles `owner`/`admin`, sujetos a RLS. Hay que verificar los permisos efectivos por columna, autenticación real e independencia entre empresas antes de habilitar escritura.
- El archivo `lk_one_crm_up.sql` se conserva como referencia histórica: **no volver a ejecutarlo en staging**, pues su migración ya figura aplicada. Su rollback `lk_one_crm_down.sql` retira concesiones y políticas pero conserva datos y la columna de documento; no equivale a deshacer íntegramente el cambio.
- `src/modules/Customers.tsx` mantiene `writeEnabled={false}`: es una interfaz de lectura hasta completar las pruebas reales. No hay usuarios ni empresas creados en este proyecto por el momento.
- Las variables de Cloudflare Pages (`VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`) deben configurarse específicamente en el entorno que se está compilando, antes de construir. La configuración Vite de la rama falla explícitamente si faltan o si la URL no coincide con staging.
- El workflow de GitHub usa una clave pública sintética `sb_publishable_CI_TEST_ONLY_NOT_A_REAL_KEY` solo para comprobar el build; **el artefacto de CI no es desplegable**. En Cloudflare debe utilizarse la clave pública real del proyecto de pruebas.

## Validaciones aún pendientes
- [ ] Configurar/confirmar variables de compilación en el entorno Cloudflare efectivo y comprobar el nuevo despliegue por navegador.
- [ ] Crear usuarios de Auth de pruebas, sus membresías, organización y sucursal ficticias; no utilizar cuentas reales sin autorización.
- [ ] Probar permisos por columna, RLS con sesiones reales, rechazo de invitados/otras empresas, FKs cruzadas y documento duplicado.
- [ ] Probar flujo React de lectura/edición/creación y su persistencia antes de cambiar `writeEnabled`.
- [ ] Revisar por separado `rls_auto_enable` y protección de contraseñas filtradas; no cambiar Google OAuth en esta fase.
- [ ] Ampliar CRM a paginación, recepción, historial y profesional de confianza; luego servicios, personal y agenda.
