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

## Día 4 (roles de empresa, superadmin, aislamiento y accesibilidad)
- `dia4_empresa_superadmin.mjs`: A) admin_empresa: el consolidado de Empresa = suma de cada acopio en Gerente (viajes, toneladas, valor, rechazos en Hoy/7/30 días, con `tasco=1`), cambiar de acopio, logo y plantillas Oscura/Gris/Clara, crear usuarios de empresa y de acopio; gerente_empresa sin Báscula/Laboratorio/Patio ni Marca ni crear usuarios. B) superadmin: crear acopio de una empresa nueva con su administrador, módulo de hornos apagado/encendido (salida solo venta), suspender y reactivar empresa y acopio. Usa una copia de la App en `/home/claude/tools/app_dia4` con `window.__app` (solo lectura) para leer sus variables internas.
- El simulador con `tasco=1` da proveedores, minas y vehículos al acopio Tasco (A2); la demo le llena 30 días al entrar como administrador.
- `sql/aislamiento_dia4.sql`: crea una 2ª empresa (acopio TUN01) con datos hechos por sus propios usuarios y prueba que ningún usuario de la otra empresa vea ni cambie viajes, análisis, pilas, `pilas_saldo`, salidas, `salidas_origen`, hornos, cargues, liquidaciones, proveedores ni usuarios (también `composicion_pila` y `trazabilidad`); mezclas entre acopios (pila, horno, cargue, proveedor de otro acopio); usuario desactivado; empresa y acopio suspendidos; módulo de hornos apagado.
- `dia4_accesibilidad.mjs` (necesita `npm install axe-core`): 10 pantallas × 3 plantillas × 390/1280 px con axe-core (WCAG 2.1 AA), toques < 44 px, foco visible con Tab, textos cortados, desborde horizontal y contraste de los colores por tipo de carbón.

## Día 5 (un día completo con los 9 roles y regresión)
- `dia5_dia_completo.mjs`: 20 viajes en 4 tandas (Báscula entrada → Patio pila → Laboratorio → Báscula salida), venta de térmico y 3 cargues (Patio), deshorne (Administrador), liquidación y pago de todos los proveedores (Contabilidad), revisión en Gerente, Empresa (gerente y administrador de la empresa) y Acopios (superadmin); concilia recibido = en pilas + salidas + sin pila, carbón de cada cargue = suma de orígenes, valor liquidado = suma a mano, y busca estados imposibles (saldo negativo, viaje que aporta más de lo que pesó, liquidado incompleto, coque sin deshorne, etc.). Al final abre las 9 páginas a la vez con el estado final. Para que la demo automática no agregue viajes en medio, cambia el NIT de la empresa demo en la copia. Capturas y `estado_final.json` en `/home/claude/shots/dia5`.
- `dia2_zona_horaria.mjs` elige un camión que no esté adentro (regla v2.8).
- El simulador ahora rechaza cambiar de pila un viaje liquidado o que ya tuvo salidas (como la base).
- `sql/reglas_v2_8_prueba.sql` crea su propio viaje sin análisis (antes fallaba si se corría temprano).
- `dia4_empresa_superadmin.mjs` crea un logo de prueba si no existe `logo_prueba.png`.
- `package.json` fija axe-core 4.10.3 (la versión con la que se midió el día 4). Con axe-core 4.14 aparecen reglas más estrictas: 105 avisos de "nombre accesible distinto al texto visible" (botón de cuenta, WhatsApp, etapas) y 24 de contraste en el texto sobre las donas y anillos; quedan como pendiente.

## Acceso para dueños de mina e ingenieros (rol "minero", v2.11)
- `minero.mjs`: el administrador crea un dueño (proveedor) y un ingeniero (una mina), "Enviar acceso" por WhatsApp (enlace y correo, sin contraseña); el dueño y el ingeniero ven solo "Mis viajes": viajes, rechazos y castigos con motivo, liquidaciones y valor por viaje, igual a la cuenta a mano, sin entrar a otras pantallas. El simulador acepta `rol=minero&prov=P2&mina=M9`.
- `sql/minero_v2_11.sql`: con `supabase/v2_11_acceso_minero.sql` en la base local: el minero no lee ninguna tabla directo (todo en 0), sus funciones devuelven solo su proveedor o su mina, la liquidación cuadra al peso y no puede registrar viajes ni marcar pagos.

## Menú lateral de vidrio (v4.1)
- `menu.mjs`: pestaña activa alineada en cada sección, alertas y leídas, árbol de Datos, modo noche y contraído (se recuerdan al recargar), celular (abrir, navegar, cerrar, 44 px, sin desborde) y que los 9 roles vean solo sus secciones, a 1280 y 390 px.
