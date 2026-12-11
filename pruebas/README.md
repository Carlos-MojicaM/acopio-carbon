# Pruebas de la App de acopio

Herramientas para probar la App sin tocar la base de datos real. No contienen claves ni datos reales.

## Preparar (sesión nueva)
```bash
git clone https://github.com/Carlos-MojicaM/acopio-carbon /home/claude/acopio-carbon
mkdir -p /home/claude/tools /home/claude/shots /home/claude/galeria
cp -r /home/claude/acopio-carbon/pruebas/* /home/claude/tools/
cd /home/claude/tools && npm install          # playwright y qrcode-generator
# Chromium: export CHROME=<ruta>; por defecto /opt/pw-browsers/chromium-*/chrome-linux64/chrome
# (si no existe: npx playwright install chromium y usar esa ruta)
```
Los scripts esperan la App en `/home/claude/acopio-carbon` y escriben capturas en `/home/claude/shots`.

## Qué hay
- `mock-supabase.js`: copia en memoria de Supabase (empresa demo, 2 acopios, 30 días de viajes, hornos). Parámetros en la URL: `rol=` (superadmin, admin_empresa, gerente_empresa, admin, gerente, bascula, laboratorio, patio, contabilidad), `tema=`, `vacio=1`, `gap=N`, `hornos=0` (módulo apagado), `sin26=1` (base sin v2.6), `login=1`.
- `test.mjs func`: flujo completo (viaje, salida, RUCOM, laboratorio, patio, liquidación, menús de los 9 roles). `test.mjs shots`: capturas.
- `hornos_test.mjs`: salidas de pila, venta, cargue, deshorne, origen, anular, módulo apagado y encendido.
- `galeria.mjs` + `informe.py` + `informe.tpl` + `acc.mjs`: capturas de todas las pantallas por rol y la página de informe.
- `sql/`: base PostgreSQL local de prueba. `crear_bd_prueba.sh` crea la base `t26` con esquema, permisos v2.5, demo y v2.6 (necesita `sudo pg_ctlcluster 16 main start`). `permisos_v2_6.sql` prueba permisos por rol (cambiar el id del acopio en `t.ac`).
- `dia1_bascula_patio.mjs` (día 1): `node dia1_bascula_patio.mjs A|B|XSS|todo`. A = 15 entradas y salidas en báscula, bloqueos RUCOM/título y pantallas prohibidas; B = patio (descargar, saldos, 3 ventas, cargue con mezcla y agregar carbón, exceso, origen); XSS = nombres con HTML en 10 pantallas. Capturas en `/home/claude/shots/dia1`.
- `sql/seguridad_dia1.sql` (día 1): pruebas de permisos por rol en la base `t26` (pesos, RUCOM, trazabilidad, hornos, entre acopios, anon y flujos normales). Para probar la propuesta `supabase/seguridad_v2_7.sql`, correrla antes.

## Día 2 (laboratorio, pagos y revisión de código)
- `dia2_lab_pagos.mjs`: 11 viajes por la báscula (entrada y salida) y patio como admin; 10 análisis + 1 después de cambiar límite y regla como laboratorio (castigo a mano vs App, aviso al escribir, color del tipo, Datos sin precios); precio congelado (admin cambia el precio); contabilidad: menús, por liquidar solo completos, suma a mano vs liquidación, marcar pagada, gráfico por proveedor. La base del simulador pasa de un rol a otro con `window.__D0`.
- `dia2_zona_horaria.mjs`: la App con el equipo en UTC muestra la hora de Colombia.
- `sql/lab_pagos_dia2.sql`: lo mismo contra los triggers reales en la base local (`crear_bd_prueba.sh` antes; opcional `supabase/pagos_v2_7.sql`).

## Día 3 (administrador, gerente, hornos y auditoría de producción)
- `dia3_admin_gerente_hornos.mjs`: A) admin cambia el precio de MV (los análisis viejos conservan el suyo y el valor del gerente no cambia), meta 450 t y el anillo en Hoy/7/30 días, crea y desactiva un usuario, Datos con todas las secciones; B) gerente: toneladas, valor, viajes y rechazados contra la suma a mano en Hoy/7/30 días, recorrido por etapas, ficha ampliada con filtros, inventario = saldo; C) hornos: 3 cargues con mezcla, agregar carbón, capacidad, deshornar antes del cargue o del último carbón (rechazado), deshornes como admin y patio, rendimiento y tiempo medio, anular salida de un cargue deshornado (rechazado) y Origen que suma el carbón cargado. Capturas en `/home/claude/shots/dia3`.
- `dia3_produccion.mjs`: muchos datos (`por_dia=200`, tope `maxfilas=1000` como Supabase), demo en la primera entrada con conexión lenta (`lento=ms`), conexión caída (`caida=1`) y tamaño de cada recarga por tiempo real. `SOLO1=1` o `SOLO3=1` corren solo una parte.
- `sql/hornos_dia3.sql`: las reglas de hornos con los triggers reales (después de v2.7 y v2.8; para probar la propuesta, correr antes `supabase/v2_9_hornos_y_trazabilidad.sql`).
- El simulador ahora: perfiles nuevos quedan activos (como la base), `range()` y varios `order()`, y las reglas de horas de los hornos de v2.9.
- `dia3_tiempo_real.mjs`: tiempo real por viaje (`rt=1` en el simulador emite avisos como Supabase; `window.__emit` simula a otro usuario, `window.__rtEstado` corta y vuelve el canal) y reintento al abrir sin conexión. Con `APPDIR=<carpeta>` compara con otra versión de la App (p. ej. main).
- El simulador reparte las salidas "primero en entrar, primero en salir", igual que v2.9.
