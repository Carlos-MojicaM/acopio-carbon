# Contexto para continuar · App Acopio de Carbón

Documento de traspaso entre sesiones. Léelo completo antes de tocar código.
Última actualización: 06-12-2026.

## Qué es
App web multi-empresa para la **recepción de carbón metalúrgico en centros de acopio**:
báscula → laboratorio → patio (pilas) → liquidación y pago a proveedores → dashboard del gerente.
Es independiente de TrazHabilidad (toma ideas de ella, pero tiene su propia base de datos).
Meta del proyecto mayor: automatizar compra y transformación de carbón metalúrgico a coque.

El dueño (Carlos) **no es programador**: explicar en español sencillo, pasos numerados,
y verificar el resultado final antes de entregar (regla absoluta: revisar dos veces).
Optimizar créditos: no usar Cowork sin su autorización.

## Dónde vive
- **App publicada:** https://acopios.paisminero.com (GitHub Pages, dominio propio; también carlos-mojicam.github.io/acopio-carbon).
- **Código:** GitHub `Carlos-MojicaM/acopio-carbon` (antes acopio-carb-n; redirige). Rama `main`. Archivos: `index.html` (estilos y cascarón), `app.js` (toda la lógica), `supabase/` (scripts SQL), `CNAME`.
- **Base de datos:** Supabase, proyecto `acopio-carbón`, URL `https://lvqvwzzxshzondlmcvzl.supabase.co`, región São Paulo, plan Free. La clave **publishable** está en `app.js` (es pública). La clave secreta nunca va al código ni al chat.
- **Proyecto en claude.ai:** "Automatizacion Minas" (plan original en `claude/Plan_Automatizacion_Recepcion_Carbon.md`).

## Arquitectura de datos (Supabase / PostgreSQL)
Versión actual del esquema: **v2.4**. Scripts en `supabase/`:
- `esquema.sql`: instala todo desde cero (BORRA datos). Conserva superadmins.
- `actualizar_a_v2_4.sql`: actualiza una base existente sin borrar (código automático + empresas + marca + precios congelados/liquidaciones). Repetible.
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
Diseño actual: fuentes Archivo / Archivo Narrow, acento #e8572a (coque), temas por CSS `data-tema`.

## Cómo se prueba (no hay acceso a Supabase desde el sandbox)
1. SQL: PostgreSQL 16 local con "stubs" de `auth`, `storage` y la publicación `supabase_realtime`; correr scripts y pruebas de permisos por rol con `set role authenticated` + `request.jwt.sub`.
2. App: Playwright cargando `index.html` y reemplazando el CDN de supabase-js por un **mock** en memoria (tablas, triggers básicos, RPCs). Capturas a 390 px (celular) y 1280 px.
3. Publicar: commit + push a `main` (GitHub Pages despliega solo). Verificar con `git ls-remote`.

## Pendientes conocidos
- Confirmar que Carlos ejecutó `actualizar_a_v2_4.sql` en Supabase (si no, la App falla con "precio_ton does not exist").
- Báscula real: falta marca/modelo de báscula e indicador y nombre del software (agente en el PC de la báscula reemplaza `BasculaSimulada`).
- Tabla real de precios, castigos y bonificaciones.
- WhatsApp automático (API oficial), recuperación de contraseña por correo, liquidar viajes de más de 30 días, Supabase Pro antes de producción.
- Fase siguiente del proyecto: patio → mezclas → hornos de coque.

## Próximo trabajo pedido (06-12-2026)
**Rediseño completo** de la App: más interactiva, más amigable de navegar, moderna, con dashboards deslumbrantes, sin perder ninguna función ni los permisos. Mantener "Gerente" como reporte completo y conciliado con fichas ampliables, y navegación pensada para el celular. Mantener las 3 plantillas por empresa (Oscura, Gris, Clara) y el logo.
