# Acopio de Carbón

App web **multi-acopio** para la recepción de carbón metalúrgico: báscula, laboratorio, patio, pagos a proveedores y dashboard del gerente. Cada empresa (NIT) puede tener varios acopios; cada acopio tiene sus propios usuarios, proveedores y precios. Los usuarios de empresa ven todos sus acopios y una vista consolidada. El superadministrador da de alta empresas y acopios y hace el soporte.

Scripts de base de datos (carpeta `supabase/`): `esquema.sql` instala todo desde cero (v2.2); `parche_codigo_acopio.sql` y `parche_empresas.sql` actualizan una base existente sin borrar datos.

- **Datos:** Supabase (PostgreSQL). El esquema está en `supabase/esquema.sql`.
- **App:** `index.html` + `app.js`, publicada con GitHub Pages.
- **Báscula:** por ahora en modo simulado. El adaptador para la báscula real está en `app.js` (sección "Báscula: adaptador").

La clave que aparece en `app.js` es la clave **pública** de Supabase. La seguridad la dan los permisos por rol de la base de datos. Nunca subas aquí la clave secreta (service_role).
