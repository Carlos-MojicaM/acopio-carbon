# Contexto para continuar · App Acopio de Carbón

Documento de traspaso entre sesiones. Léelo completo antes de tocar código.
Última actualización: 12-12-2026 (v2.10: accesibilidad y diseño de las pruebas del día 4; v2.9: trazabilidad primero en entrar, consultas por páginas, tiempo real por viaje, horas de hornos).

## Qué es
App web multi-empresa para la **recepción de carbón metalúrgico en centros de acopio**:
báscula → laboratorio → patio (pilas) → liquidación y pago a proveedores → dashboard del gerente.
Es independiente de TrazHabilidad (toma ideas de ella, pero tiene su propia base de datos).
Meta del proyecto mayor: automatizar compra y transformación de carbón metalúrgico a coque.

El dueño (Carlos) **no es programador**: explicar en español sencillo, pasos numerados,
y verificar el resultado final antes de entregar (regla absoluta: revisar dos veces).
Optimizar créditos: no usar Cowork sin su autorización.

## Dónde vive
- **App publicada:** https://acopios.paisminero.com, servida por **Cloudflare Pages** (proyecto `acopio-carbon`, también https://acopio-carbon.pages.dev) desde el 08-12-2026. DNS en el cPanel de ClicPanda: registro CNAME `acopios` → `acopio-carbon.pages.dev` (paisminero.com NO está en Cloudflare; solo cambia ese subdominio). Antes estaba en GitHub Pages.
- **Dominio por empresa (plan):** cada empresa puede tener un subdominio propio (`acopio.empresa.com`) con un CNAME a `acopio-carbon.pages.dev`; primero se agrega en Cloudflare → Pages → Custom domains (evita error 522) y luego el CNAME. Un dominio raíz exigiría pasar esa zona a Cloudflare. No usar el Worker `acopio-carbon` (creado por error; los Workers solo aceptan dominios de zonas en Cloudflare).
- **Código:** GitHub `Carlos-MojicaM/acopio-carbon` (antes acopio-carb-n; redirige). Rama `main`. Archivos: `index.html` (estilos y cascarón), `app.js` (toda la lógica), `supabase/` (scripts SQL), `CNAME`.
- **Base de datos:** Supabase, proyecto `acopio-carbón`, URL `https://lvqvwzzxshzondlmcvzl.supabase.co`, región São Paulo, plan Free. La clave **publishable** está en `app.js` (es pública). La clave secreta nunca va al código ni al chat.
- **Proyecto en claude.ai:** "Automatizacion Minas" (plan original en `claude/Plan_Automatizacion_Recepcion_Carbon.md`).

## Arquitectura de datos (Supabase / PostgreSQL)
Versión actual del esquema: **v2.5** (Carlos corrió `datos_por_rol_v2_5.sql` el 06-12-2026). Scripts en `supabase/`:
- `esquema.sql`: instala todo desde cero (BORRA datos). Conserva superadmins.
- `actualizar_a_v2_4.sql`: actualiza una base existente sin borrar (código automático + empresas + marca + precios congelados/liquidaciones). Repetible.
- `datos_por_rol_v2_5.sql`: permisos de edición por rol (proveedores/minas: admin, gerente, contabilidad; vehículos: + báscula; límites de calidad y reglas: + laboratorio; pilas: + patio; precio y meta: admin y gerente; trigger `proteger_precio`). Repetible.
- `hornos_trazabilidad_v2_6.sql` (08-12-2026): salidas de pila (`salidas_pila`, destino horno o venta) con reparto entre los viajes que hay en la pila a esa hora (`salidas_origen`, lo llena el trigger `repartir_salida`; proporcional hasta v2.8, primero en entrar desde v2.9); vista `pilas_saldo` (entradas − salidas); RPC `composicion_pila(p)` y `trazabilidad(p_cargue, p_salida)`; módulo oculto de hornos por empresa (`empresas.modulo_hornos`, solo superadmin lo enciende): `hornos`, `cargues_horno` (inicio, fin, carbon_kg automático, coque_kg y calidad del coque, un cargue abierto por horno). Un viaje con salidas no puede cambiar de pila. Empresa demo: módulo encendido y 8 baterías de 120 t. Repetible.
- `v2_7_seguridad_y_pagos.sql` (10-12-2026, de las pruebas días 1 y 2; une `seguridad_v2_7.sql` y `pagos_v2_7.sql`): reglas por rol al editar o borrar viajes (Patio solo asigna pila, Báscula solo registra la salida una vez, RUCOM y título al cambiar proveedor o mina, un viaje con salidas no baja de lo despachado ni se borra), salidas de una pila en fila, cargue deshornado solo lo corrigen admin o gerente, `creado_por` lo pone el servidor, por liquidar solo viajes completos (con pila o rechazados) y un viaje liquidado no cambia de pila. Repetible.
- `reglas_v2_8.sql` (10-12-2026, decisiones de Carlos): un camión adentro (sin pesaje de salida) no vuelve a entrar; un horno no se carga por encima de su capacidad; el análisis guarda las reglas y especificaciones del día (`reglas_usadas`, `specs_usadas`) y una corrección usa esas, no las vigentes; los hornos (crear, cambiar, borrar) solo los maneja el Administrador del acopio (jefe de planta). Patio sigue cargando y deshornando. Repetible. Prueba: `pruebas/sql/reglas_v2_8_prueba.sql`.
- `v2_9_hornos_y_trazabilidad.sql` (11-12-2026, pruebas día 3 y decisiones de Carlos): el carbón que entra a un cargue no puede tener hora anterior a la hora de cargue; no se deshorna antes del último carbón agregado; índice de viajes por pila; **trazabilidad "primero en entrar, primero en salir"** (`repartir_salida` toma los viajes más viejos de la pila; reemplaza el reparto proporcional, las salidas viejas no cambian); un horno no se carga dos veces a la misma hora (índice único horno+inicio). Repetible. Prueba: `pruebas/sql/hornos_dia3.sql`.
- `v2_10_gerente_empresa_hornos.sql` (12-12-2026, decisión de Carlos): el gerente de la empresa solo consulta los hornos (no crea, cambia ni anula cargues ni salidas a horno). Repetible. Prueba: `pruebas/sql/gerente_empresa_hornos_v2_10.sql`.
- `datos_demo.sql` / `borrar_demo.sql`: empresa demo NIT 999999999 con 2 acopios y 30 días de viajes.

Modelo:
- `empresas` (NIT normalizado único, logo como data-URL, tema `clara|gris|oscura`, activo).
- `acopios` (empresa_id, código automático = 3 letras del municipio + consecutivo: SAM01).
- `perfiles` (usuario de Supabase Auth): roles `superadmin` | `admin_empresa`, `gerente_empresa` (empresa_id) | `admin`, `gerente`, `bascula`, `laboratorio`, `patio`, `contabilidad` (acopio_id).
- Por acopio: `especificaciones` (precio y límites por tipo BV/MV/AV/TE), `configuracion` (meta_diaria_t, reglas_calidad JSON), `pilas`, `proveedores`, `minas`, `vehiculos` (PK acopio+placa).
- `viajes` (id = CODIGO-AAAAMMDD-NNN generado por trigger; bloquea RUCOM/título vencidos), `analisis_lab` (trigger clasifica tipo real, calcula castigo/semáforo y **congela precio_ton**), `liquidaciones` (cerradas con RPC; viajes liquidados quedan bloqueados), `pesajes_bascula` (crudo del agente).
- Seguridad: RLS en todo con `puede(acopio, roles)` y `mi_rol_en(acopio)`. RPCs: `cerrar_liquidacion`, `marcar_liquidacion_pagada`, `actualizar_marca_empresa`, `borrar_datos_acopio`.
- Auth: Confirm email APAGADO; usuarios se crean desde la App con un segundo cliente `signUp` + insert en perfiles.

## App (app.js) — pantallas
Gerente (reporte completo, conciliación por etapas, fichas ampliables a pantalla completa con "‹ Volver"),
Empresa (consolidado de acopios), Báscula (indicador con **báscula simulada** detrás de un adaptador `Bascula`/`BasculaSimulada`), Laboratorio, Patio, Pagos (por liquidar / liquidaciones / pagadas), Fichas (marca, proveedores, minas, vehículos, precios, reglas de castigo, meta, datos de prueba), Usuarios, Acopios (superadmin).
Navegación: barra inferior en celular (4 accesos + "Más"), menú superior en escritorio. Tiempo real con canal Supabase filtrado por acopio.
Diseño actual (rediseño Hallmark del 06-12-2026, commit a3f8cdb): fuente Archivo variable (la versión angosta sale de `font-stretch`), acento coque #e8572a, todos los colores como tokens en `:root` y temas por CSS `data-theme` (clara | gris | oscura; en la base de datos sigue la columna `tema`). Gerente: bloque de toneladas con anillo de meta, **recorrido de los viajes** (conciliación por etapas, cada etapa abre su lista), 4 cifras tocables, alertas, mezcla con pestañas Tipo/Origen/Proveedor, llegadas por hora, inventario, calidad y últimos viajes. Fichas ampliadas con totales y filtros (Sin salida, Sin análisis, Sin pila, Rechazados, Completos). Báscula con indicador grande y botón de captura fijo abajo en el celular.
Pantalla **Datos** por rol (06-12-2026): la antigua "Fichas" (hash `#maestros`) es ahora "Datos" y la ven todos los roles del acopio; cada uno ve solo sus secciones (mapa `DATOS` y `ed()` en app.js, igual que v2.5), con lista "Lo que te falta llenar" (`pendientes()`); al entrar, si faltan datos, va primero a Datos una vez por sesión. **Demo al día** (07-12-2026): `demoAlDia()` corre al entrar a un acopio de la empresa demo (NIT 999999999) solo si el rol efectivo es admin (superadmin/admin_empresa/admin): rellena días sin viajes de los últimos 30, crea los viajes de hoy según la hora (16–24 por día entre 6 y 18 h; los últimos quedan a medio proceso) y completa pila/salida/laboratorio de los de hoy que ya llevan rato. Nunca toca empresas reales. Orden del proceso (definido por Carlos): báscula (entrada) → patio (pila) → laboratorio → pesaje de salida → liquidado → pagado; así están las etapas del recorrido, el estado de cada viaje y los filtros. Colores fijos por tipo: BV negro, MV gris, AV naranja, TE gris claro (`cTipo`, tokens `--tbv/--tmv/--tav/--tte`).
Datos y tiempo real (11-12-2026): Supabase entrega máximo 1.000 filas por consulta, así que viajes, salidas, cargues, liquidaciones del gerente y consolidado de Empresa se piden por páginas (`todas()`). El tiempo real ya no recarga los 30 días: cada aviso de `viajes`/`analisis_lab` trae solo ese viaje (`refrescarViajes`) y los saldos; los de `salidas_pila`/`cargues_horno` recargan el patio. Si el canal se cae o la pestaña estuvo oculta más de 1 minuto, se recarga todo una vez; si la App abre sin conexión, reintenta cada 15 s. La demo (`demoAlDia`, `demoSalidas`) corre después de pintar la pantalla, en paquetes por día, sin bloquear botones (`demoCorriendo`) y sin duplicarse.
Salidas y hornos (08-12-2026): Patio muestra el saldo real (vista `pilas_saldo`), registra salidas (venta a tercero o a un cargue de horno), lista las salidas de 30 días y abre el **Origen** de cada pila, cargue o venta (por tipo, proveedor, mina y viaje, con calidad ponderada). Pantalla **Hornos** (`#hornos`, solo si el módulo está activo; roles superadmin, admin_empresa, gerente_empresa, admin, gerente y patio): hornos libres o en coquización con tiempo transcurrido, cargar (mezcla por pilas), agregar carbón, deshornar (coque y su calidad: cenizas, MV, azufre, humedad, CSR, CRI), rendimiento y tiempo medio. Datos → Hornos (admin, gerente, patio). Acopios (superadmin) tiene el botón para activar el módulo por empresa. `demoSalidas()` simula en la demo cargues diarios (hasta 3 baterías a las 15 h, ~92 % de lo recibido ese día) y venta del térmico. Sin el script v2.6 la App sigue funcionando como antes.
Segunda ronda (commit d0a3e08, 06-12-2026): animaciones de entrada (clases `.anim`, `.gx`, `.gy`, `.cnt` con cifras que suben; motor `entrada()` con MutationObserver sobre `#view`, solo al cambiar de vista o período; respeta reducir movimiento), gráfico de toneladas por día con meta (`barrasDia`), mezcla en dona (`dona`), Laboratorio con cola tocable (`data-lab`) y aviso de especificación (`revisarLab`), Patio con anillos por pila, Pagos con gráfico por proveedor, Fichas con tarjetas de resumen (`data-fx`), Usuarios en tarjetas, Empresa y Acopios con gráficos y tarjetas.

## Cómo se prueba (no hay acceso a Supabase desde el sandbox)
1. SQL: PostgreSQL 16 local con "stubs" de `auth`, `storage` y la publicación `supabase_realtime`; correr scripts y pruebas de permisos por rol con `set role authenticated` + `request.jwt.sub`.
2. App: Playwright cargando `index.html` y reemplazando el CDN de supabase-js por un **mock** en memoria (tablas, triggers básicos, RPCs). Capturas a 390 px (celular) y 1280 px.
3. Publicar: commit + push a `main` (Cloudflare Pages despliega solo, ~1 min). Verificar con `git ls-remote` y cargando app.js en https://acopio-carbon.pages.dev.

Accesibilidad y diseño (12-12-2026, pruebas día 4, aprobado por Carlos): verde `--ok` más oscuro en Clara (#11733f) y Gris (#0f6235) para contraste AA; borde de contraste para BV en Oscura y TE en Clara/Gris (colores por tipo sin cambio); en escritorio, con 9 o más accesos el menú va sin íconos para que no se corten los nombres; en celular todo lo tocable mide ≥ 44 px; nombres accesibles (`aria-label`) en campos sin etiqueta; tablas `.scroll` con `tabindex=0`; Empresa con tarjetas de cifras (`.kpis.emp`) que no se desbordan. Prueba: `pruebas/dia4_accesibilidad.mjs` (axe-core: 0 errores). Aislamiento entre empresas probado en la base local: 0 fugas (`pruebas/sql/aislamiento_dia4.sql`). Decisiones de Carlos (12-12-2026): AV naranja #c96a10 en Clara y Gris (Oscura sigue #f28c28); nombres largos de proveedor en hasta 2 líneas; **el gerente de la empresa solo consulta Hornos** (App sin botones de cargar/agregar/deshornar; en la base `supabase/v2_10_gerente_empresa_hornos.sql`, repetible, va después de v2.9; prueba `pruebas/sql/gerente_empresa_hornos_v2_10.sql`).

## Pendientes conocidos
- Confirmar que Carlos ejecutó `actualizar_a_v2_4.sql` en Supabase (si no, la App falla con "precio_ton does not exist").
- Báscula real: falta marca/modelo de báscula e indicador y nombre del software (agente en el PC de la báscula reemplaza `BasculaSimulada`).
- Tabla real de precios, castigos y bonificaciones.
- WhatsApp automático (API oficial), recuperación de contraseña por correo, liquidar viajes de más de 30 días.
- **Supabase Pro antes de producción** (el plan Free no tiene copias de seguridad; 500 MB y 5 GB de descarga/mes). Carlos debe correr `v2_9_hornos_y_trazabilidad.sql` (pendiente al 11-12-2026) y luego `v2_10_gerente_empresa_hornos.sql` (pendiente al 12-12-2026) en Supabase.
- Fase siguiente del proyecto: mezclas recomendadas para hornos, despacho de coque a clientes.
- Parámetros reales de los hornos (tipo, capacidad, tiempo de coquización). Método de trazabilidad: decidido el 11-12-2026, primero en entrar, primero en salir.

## Pruebas del rediseño
Mock de supabase-js en memoria (empresa demo, 2 acopios, 30 días de viajes, liquidaciones) y Playwright: se probaron crear viaje, salida, bloqueo por RUCOM, laboratorio, patio, cerrar y pagar liquidación, filtros, menús de los 9 roles y capturas a 390 y 1280 px en las 3 plantillas. El mock y el script quedaron en el sandbox de la sesión (no en el repo); si se necesitan, se rehacen con esta descripción.

## Próximo trabajo
Pendientes de la lista anterior. El rediseño pedido el 06-12-2026 ya está publicado.
