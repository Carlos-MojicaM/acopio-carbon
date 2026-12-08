<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pantallas por rol</title>
<meta name="claude:search" content="Informe visual de pruebas de una app de recepción de carbón: muestra cada pantalla tal como la ve cada uno de los nueve roles en el celular. Se recorre rol por rol en carruseles de capturas y se toca una para verla completa. Parecido a una galería de capturas o un reporte de QA.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..100,400..800&display=swap" rel="stylesheet">
<style>
/* VOICE: informe de obra, claro y directo
IDEA: la tablilla del supervisor con las fotos de cada puesto
PICTURE: las capturas reales del celular, grandes, en fila por rol
COLOUR and TYPE: carbón #15171a, papel #f4f3f0, acento coque #e8572a; Archivo
LAYOUT: resultado arriba, luego un carrusel por rol */
:root{color-scheme:light dark;--bg:light-dark(#f4f3f0,#121315);--ink:light-dark(#15171a,#eceae6);--mut:light-dark(#5d6168,#a2a6ad);--card:light-dark(#fff,#1c1e21);--line:light-dark(#dedbd5,#2d3034);--ac:#e8572a;--ok:light-dark(#1d7a46,#5fcf8e);--bad:light-dark(#b3261e,#ff8a80)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}html{scroll-padding-top:64px}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Archivo,system-ui,sans-serif;overflow-x:clip}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
.band{padding:clamp(24px,4vw,56px) max(5vw,16px);max-width:1240px;margin:0 auto}
h1{font-size:clamp(32px,5vw,48px);line-height:1.05;margin:0 0 12px;text-wrap:balance;font-stretch:85%;font-weight:800}
h2{font-size:28px;line-height:1.1;margin:0 0 4px;font-stretch:85%}
p{margin:0 0 10px;max-width:68ch}.mut{color:var(--mut)}
</style></head><body>
<style>
.hero{background:#15171a;color:#f4f3f0}.hero .mut{color:#a2a6ad}
.res{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:12px;margin-top:22px}
.res div{background:#1f2226;border-radius:14px;padding:16px}.res b{display:block;font-size:34px;line-height:1.1;color:#fff}.res b.g{color:#5fcf8e}
.nav{position:sticky;top:0;z-index:5;background:var(--bg);border-bottom:1px solid var(--line);display:flex;gap:6px;overflow-x:auto;padding:10px max(5vw,16px)}
.nav a{flex:none;color:var(--ink);text-decoration:none;font-size:14px;padding:8px 12px;border-radius:99px;border:1px solid var(--line);min-height:40px;display:flex;align-items:center}
.nav a:hover,.nav a:focus-visible{border-color:var(--ac);outline:none}
.obs{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px 18px 38px;margin-top:8px;max-width:80ch}.obs li{margin-bottom:8px}
</style>
<div class="hero"><div class="band">
<h1>Cada rol ve solo lo suyo</h1>
<p class="mut">Prueba automática del 8 de diciembre de 2026, actualizada con salidas de pila y hornos, con la empresa demo (Coquizadora Boyacá), a tamaño de celular. Toca cualquier captura para verla completa.</p>
<div class="res"><div><b class="g">@@M@@</b>roles con el menú esperado</div><div><b class="g">@@P@@</b>rutas prohibidas bloqueadas</div><div><b>@@S@@</b>pantallas revisadas</div><div><b class="g">@@E@@</b>errores en la App</div></div>
</div></div>
<nav class="nav" aria-label="Roles">@@NAV@@<a href="#hallazgos">Hallazgos</a></nav>
<style>
.rol header{margin-bottom:14px}
.chk{list-style:none;padding:0;margin:8px 0 0;display:grid;gap:6px}.chk li{padding-left:26px;position:relative;font-size:15px}
.chk li::before{content:"";position:absolute;left:4px;top:6px;width:11px;height:6px;border:solid var(--ok);border-width:0 0 2.5px 2.5px;transform:rotate(-45deg)}
.chk li.bad::before{border-color:var(--bad)}
.row{display:flex;gap:18px;overflow-x:auto;scroll-snap-type:x mandatory;padding:8px 8px 14px}
.sc{flex:none;width:min(240px,62vw);margin:0;scroll-snap-align:start}
.ph{display:block;width:100%;padding:0;border:0;border-radius:22px;overflow:hidden;background:#000;cursor:zoom-in;box-shadow:0 0 0 6px #15171a,0 10px 24px rgb(0 0 0/.18)}
.ph:focus-visible{outline:3px solid var(--ac);outline-offset:8px}
.ph img{display:block;width:100%;height:auto}
figcaption{margin-top:14px;font-size:15px}figcaption span{display:block;font-size:13px;color:var(--mut)}
.rol+.rol{border-top:1px solid var(--line)}
</style>
@@SECS@@
<section class="band" id="hallazgos"><h2>Hallazgos</h2>
<p class="mut">Lo que funcionó y lo que conviene revisar.</p>
<ul class="obs">
<li><b>Funciona:</b> cada rol ve solo su menú y sus secciones de Datos. Si escribe a mano la dirección de una pantalla que no le toca, la App lo devuelve a la suya.</li>
<li><b>Funciona:</b> el recorrido completo de un viaje (entrada, bloqueo por RUCOM vencido, salida, análisis de laboratorio, descarga en pila, liquidación y pago) pasó en la prueba funcional.</li>
<li><b>Corregido:</b> el patio ya descuenta el carbón que sale. Con las salidas diarias simuladas a hornos y la venta del térmico, la ocupación de la demo bajó de 165 % a cerca de 40 %.</li>
<li><b>Funciona:</b> cargar un horno con una mezcla de pilas, agregar carbón, deshornar con coque y calidad, y seguir cualquier cargue o venta hasta sus viajes, minas y proveedores. Patio, administrador y gerente ven Hornos; contabilidad, báscula y laboratorio no. Con el módulo apagado, Hornos desaparece del menú y la salida solo permite venta.</li>
<li><b>Nota:</b> la simulación de la demo solo corre cuando entra un administrador; por eso, en las capturas de Patio y Gerente, Hornos aparece sin cargues.</li>
<li><b>Límite de esta prueba:</b> se hizo con una copia simulada de la base de datos, no con Supabase real. Muestra lo que ve cada rol; los permisos de la base de datos se probaron aparte, en una copia local, el 6 de diciembre.</li>
</ul></section>
<style>
dialog{border:0;padding:0;background:transparent;max-width:100vw;max-height:100vh;width:100vw;height:100vh}
dialog::backdrop{background:rgb(10 11 12/.9)}
.lb{height:100%;overflow:auto;display:flex;justify-content:center;padding:60px 12px 24px}
.lb img{width:min(430px,100%);height:auto;border-radius:16px;align-self:flex-start}
.x{position:fixed;top:10px;right:12px;min-height:44px;min-width:44px;padding:0 16px;border-radius:99px;border:0;background:#f4f3f0;color:#15171a;font:600 15px Archivo,sans-serif;cursor:pointer}
.x:focus-visible{outline:3px solid var(--ac)}
</style>
<dialog id="lb" aria-label="Pantalla completa"><div class="lb"><img id="lbi" alt=""></div><button class="x" id="cx">Cerrar</button></dialog>
<script>{
const dlg=document.getElementById('lb'),im=document.getElementById('lbi');
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-full]');if(b){im.src=b.dataset.full;im.alt=b.getAttribute('aria-label')||'';dlg.showModal();dlg.querySelector('.lb').scrollTop=0}});
document.getElementById('cx').addEventListener('click',()=>dlg.close());
dlg.addEventListener('click',ev=>{if(ev.target===dlg||ev.target.classList.contains('lb'))dlg.close()});
for(const r of document.querySelectorAll('.row'))r.addEventListener('keydown',ev=>{if(ev.key==='ArrowRight'||ev.key==='ArrowLeft'){ev.preventDefault();r.scrollBy({left:(ev.key==='ArrowRight'?1:-1)*258,behavior:'smooth'})}});
}</script></body></html>
