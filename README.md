# Acopio de Carbón

App web **multi-acopio** para la recepción de carbón metalúrgico: báscula, laboratorio, patio, pagos a proveedores y dashboard del gerente. Cada acopio es una empresa independiente con sus propios usuarios y datos; el superadministrador da de alta acopios y hace el soporte.

- **Datos:** Supabase (PostgreSQL). El esquema está en `supabase/esquema.sql`.
- **App:** `index.html` + `app.js`, publicada con GitHub Pages.
- **Báscula:** por ahora en modo simulado. El adaptador para la báscula real está en `app.js` (sección "Báscula: adaptador").

La clave que aparece en `app.js` es la clave **pública** de Supabase. La seguridad la dan los permisos por rol de la base de datos. Nunca subas aquí la clave secreta (service_role).
