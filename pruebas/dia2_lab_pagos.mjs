// Día 2 del plan de pruebas: rol Laboratorio (A) y rol Contabilidad / Pagos (B) con el simulador.
// Uso: cd /home/claude/tools && node dia2_lab_pagos.mjs
// Los datos pasan de un rol a otro: se guarda la base en memoria del simulador (window.__D) y se carga en la página del rol siguiente.
// Cada castigo se calcula "a mano" con las reglas escritas en Datos (función mano) y se compara con lo que guarda y muestra la App.
import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',APP='file:///home/claude/acopio-carbon/index.html',OUT='/home/claude/shots/dia2/';fs.mkdirSync(OUT,{recursive:true});
let mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');
mock=mock.replace("const sesion=","window.__D=D;if(window.__D0){for(const k in window.__D0)D[k]=window.__D0[k];D.perfiles[0].rol=ROL;D.viajes.forEach(v=>{const k=v.id.slice(0,-4);cons[k]=Math.max(cons[k]||0,+v.id.slice(-3))})}const sesion=");
const qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/dist/qrcode.js','utf8');
const b=await chromium.launch({executablePath:EXE});const errs=[],R=[],fallas=[];
const ok=(c,t)=>{R.push((c?'OK   ':'FALLA')+' '+t);if(!c)fallas.push(t)};
async function page(w,q,snap){const p=await b.newPage({viewport:{width:w,height:w<500?844:860},deviceScaleFactor:w<500?2:1});
  p.on('pageerror',e=>errs.push(q+' '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|net::/.test(m.text()))errs.push(q+' console '+m.text())});
  if(snap)await p.addInitScript(s=>{window.__D0=JSON.parse(s)},snap);
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));
  await p.goto(APP+'?'+q);await p.waitForTimeout(2200);return p}
const hash=async(p,h)=>{await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(800)};
const D=(p,f,a)=>p.evaluate(f,a);
const esperar=async(p,sel,ms=9000)=>{const t=Date.now();while(Date.now()-t<ms){if(await p.$eval(sel,b=>!b.disabled).catch(()=>false))return true;await p.waitForTimeout(150)}return false};
const shot=async(p,n,full=false)=>{await p.evaluate(()=>document.querySelectorAll('.toast').forEach(t=>t.remove()));return p.screenshot({path:OUT+n+'.png',fullPage:full})};
const pesos=t=>+String(t).replace(/[^\d-]/g,'');
const snap=p=>p.evaluate(()=>JSON.stringify(__D));
process.on('uncaughtException',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});process.on('unhandledRejection',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});

// Cálculo a mano con las reglas de Datos: tipo por volátiles y FSI; castigo = humedad×(% por punto) + cenizas×(% por punto)
// + azufre en décimas×(% por décima) + FSI faltante×(% por punto), con tope; rechazo si cenizas o azufre pasan el máximo + margen.
function mano(l,esp,rg){const tr=l.fsi<3?'TE':l.mv<22?'BV':l.mv<31?'MV':'AV',s=esp[tr],det=[];let c=0;
  if(l.hum>s.humedad_max){const x=(l.hum-s.humedad_max)*rg.castigo_humedad_por_punto;c+=x;det.push(`hum (${l.hum}-${s.humedad_max})×${rg.castigo_humedad_por_punto}=${x.toFixed(2)}`)}
  if(l.cen>s.cenizas_max){const x=(l.cen-s.cenizas_max)*rg.castigo_cenizas_por_punto;c+=x;det.push(`cen (${l.cen}-${s.cenizas_max})×${rg.castigo_cenizas_por_punto}=${x.toFixed(2)}`)}
  if(l.az>s.azufre_max){const x=(l.az-s.azufre_max)*10*rg.castigo_azufre_por_decima;c+=x;det.push(`az (${l.az}-${s.azufre_max})×10×${rg.castigo_azufre_por_decima}=${x.toFixed(2)}`)}
  if(s.fsi_min>0&&l.fsi<s.fsi_min){const x=(s.fsi_min-l.fsi)*rg.castigo_fsi_por_punto;c+=x;det.push(`fsi (${s.fsi_min}-${l.fsi})×${rg.castigo_fsi_por_punto}=${x.toFixed(2)}`)}
  if(c>rg.castigo_maximo)det.push('tope '+rg.castigo_maximo);c=Math.min(c,rg.castigo_maximo);
  const rech=l.cen>s.cenizas_max+rg.rechazo_cenizas_sobre_max||l.az>s.azufre_max+rg.rechazo_azufre_sobre_max;if(rech)det.push('RECHAZO');
  return{tipo:tr,castigo:rech?100:Math.round(c*100)/100,sem:rech?'R':c>0?'A':'V',precio:+s.precio_ton,det:det.join(' + ')||'sin castigo'}}
const espDe=d=>Object.fromEntries(d.especificaciones.filter(e=>e.acopio_id==='A1').map(e=>[e.tipo_id,e]));
const rgDe=d=>Object.fromEntries(Object.entries(d.configuracion.find(c=>c.acopio_id==='A1'&&c.clave==='reglas_calidad').valor).map(([k,v])=>[k,+v]));

// 10 muestras + 1 para después de cambiar límites. hum, cen, mv, az, fsi
const CASOS=[
 ['TSK412','Cumple MV',{hum:6,cen:8,mv:26,az:.7,fsi:7}],
 ['BXK301','Cumple BV',{hum:6,cen:8,mv:19,az:.7,fsi:8}],
 ['UAB560','Cumple TE (FSI<3)',{hum:9,cen:12,mv:38,az:1.0,fsi:1}],
 ['UAB560','Castigo humedad (sin pila)',{hum:10.5,cen:8,mv:27,az:.7,fsi:7}],
 ['WDE781','Castigo cenizas AV',{hum:7,cen:12.3,mv:34,az:.8,fsi:5}],
 ['UAB560','Castigo azufre',{hum:6,cen:8,mv:25,az:1.15,fsi:7}],
 ['SXT220','Castigo FSI',{hum:6,cen:8,mv:26,az:.7,fsi:4}],
 ['WDE233','Castigo con tope 40 %',{hum:22,cen:14.5,mv:27,az:1.4,fsi:3}],
 ['UAB560','Rechazo por cenizas',{hum:6,cen:16,mv:26,az:.7,fsi:7}],
 ['GHP317','Rechazo por azufre',{hum:6,cen:8,mv:26,az:1.7,fsi:7}],
 ['UAB560','Después de cambiar límite y regla',{hum:10.5,cen:8,mv:27,az:.7,fsi:7}]];
const SIN_PILA=3;

/* ============ Preparación como ADMIN: 11 viajes por la báscula (entrada y salida) y pila ============ */
const pa=await page(1280,'rol=admin');const ids=[];
await hash(pa,'#bascula');
for(const [i,[pl]] of CASOS.entries()){
  await pa.click('[data-m="entrada"]').catch(()=>{});await pa.waitForTimeout(150);
  // Regla v2.8: si el camión sigue adentro (viaje abierto del simulador), primero se registra su salida
  for(const did of await pa.evaluate(pl=>window.__D.viajes.filter(v=>v.placa===pl&&v.peso_salida_kg==null).map(v=>v.id),pl)){
    await pa.click('[data-m="salida"]');await pa.waitForTimeout(250);await pa.selectOption('#selSal',did).catch(()=>{});if(await esperar(pa,'#capS'))await pa.click('#capS');await pa.waitForTimeout(300);
    await pa.click('[data-m="entrada"]');await pa.waitForTimeout(150)}
  await pa.fill('#inPl',pl);await pa.click('#btnPl');if(!await esperar(pa,'#capE')){ok(false,'Entrada '+pl+' no habilitó captura');continue}
  await pa.click('#capE');await pa.waitForTimeout(350);const id=await pa.$eval('#mbox .kv dd',d=>d.textContent);await pa.click('#mbox [data-close]');ids.push(id);
  await pa.click('[data-m="salida"]');await pa.waitForTimeout(250);await pa.selectOption('#selSal',id);
  if(!await esperar(pa,'#capS')){ok(false,'Salida '+id+' no habilitó captura');continue}await pa.click('#capS');await pa.waitForTimeout(300);
}
const vjs=await D(pa,ids=>ids.map(id=>__D.viajes.find(v=>v.id===id)),ids);
ok(vjs.every(v=>v&&v.peso_salida_kg!=null),`11 viajes creados con entrada y salida: ${ids[0]} … ${ids.at(-1)}`);
await hash(pa,'#patio');let conPila=0;
for(const [i,id] of ids.entries()){if(i===SIN_PILA)continue;const bt=await pa.$(`[data-asig="${id}"]`);if(!bt){ok(false,'Patio: '+id+' no aparece sin pila');continue}await bt.click();await pa.waitForTimeout(250);conPila++}
ok(conPila===10,'Patio: 10 viajes descargados en pila; el viaje '+ids[SIN_PILA]+' queda sin pila a propósito');
let S=await snap(pa);await pa.close();

/* ============ A) LABORATORIO ============ */
const pl=await page(390,'rol=laboratorio',S);
ok((await pl.textContent('h1'))==='Laboratorio','Laboratorio abre en su pantalla');
const menuL=await pl.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()));ok(menuL.join(',')==='Laboratorio,Datos','Menú = Laboratorio,Datos ('+menuL+')');
for(const h of ['#pagos','#patio','#bascula','#usuarios','#inicio','#hornos']){await hash(pl,h);const t=await pl.textContent('h1');ok(t==='Laboratorio','Laboratorio no entra a '+h+' (queda en '+t+')')}
async function analizar(p,i,id,l,sh){
  const d0=JSON.parse(await snap(p)),esp=mano(l,espDe(d0),rgDe(d0));
  await p.selectOption('#selLab',id);await p.waitForTimeout(300);
  for(const k of ['hum','cen','mv','az','fsi'])await p.fill('#l_'+k,String(l[k]));await p.fill('#l_pc','7400');
  await p.waitForTimeout(150);
  const prev=await p.$eval('#labPrev',e=>e.className+' | '+e.textContent),pEsp=esp.sem==='V'?'prev ok':'prev warn';
  ok(prev.startsWith(pEsp+' '),`Aviso al escribir (muestra ${i+1}): esperado "${pEsp}", App "${prev.replace(/\s+/g,' ').slice(0,110)}"`);
  if(sh)await shot(p,sh+'_formulario');
  await p.click('#fL button.pri');await p.waitForTimeout(450);
  const txt=await p.textContent('#mbox');if(sh)await shot(p,sh+'_resultado');
  const a=await D(p,id=>__D.analisis_lab.find(x=>x.viaje_id===id),id);
  const chipTxt=esp.sem==='V'?'Cumple':esp.sem==='A'?'Castigo':'Rechazo';
  ok(a&&a.tipo_real===esp.tipo&&a.semaforo===esp.sem&&Math.abs(a.castigo_pct-esp.castigo)<0.005&&+a.precio_ton===esp.precio&&txt.includes(chipTxt),
    `Muestra ${i+1} ${CASOS[i][1]} (${id}): a mano ${esp.tipo} ${esp.sem} ${esp.castigo} % [${esp.det}] precio ${esp.precio} | App ${a&&a.tipo_real} ${a&&a.semaforo} ${a&&a.castigo_pct} % precio ${a&&a.precio_ton}`);
  await p.click('#mbox [data-close]');await p.waitForTimeout(250);return{esp,a}}
const res=[];
for(let i=0;i<10;i++)res.push(await analizar(pl,i,ids[i],CASOS[i][2],i===3?'A1_lab_castigo_390':i===8?'A2_lab_rechazo_390':null));
// Tipo real y color en la lista "Analizadas hoy"
const filas=await pl.$$eval('.card h3',x=>x.map(h=>h.textContent));R.push('INFO Tarjetas en Laboratorio: '+filas.join(' / '));
const tiposLista=await pl.$$eval('.vj[data-v]',x=>x.map(b=>({id:b.dataset.v,txt:b.textContent,sw:[...b.querySelectorAll('i.sw')].map(i=>i.className)})));
R.push('INFO "Analizadas hoy" muestra '+tiposLista.length+' filas; con muestra de color: '+tiposLista.filter(t=>t.sw.length).length);
ok(tiposLista.length>0&&tiposLista.every(t=>t.sw.length>0),'Analizadas hoy: el tipo real lleva su color (BV negro, MV gris, AV naranja, TE gris claro)');
// Colores reales de cada tipo (tokens --tbv …)
const col=await pl.evaluate(()=>{const s=getComputedStyle(document.documentElement);return['tbv','tmv','tav','tte'].map(k=>k+'='+s.getPropertyValue('--'+k).trim())});R.push('INFO Colores por tipo: '+col.join(', '));
// Ficha del viaje: tipo según análisis y semáforo
await hash(pl,'#maestros');
const secL=await pl.$$eval('details.card summary',x=>x.map(s=>s.textContent.trim()));R.push('INFO Datos de laboratorio: '+secL.join(' | '));
const hayPrecio=await pl.$('input[data-k="precio_ton"]'),hayCol=(await pl.$$eval('#fx-esp th',x=>x.map(t=>t.textContent))).join(',');
ok(!hayPrecio&&!/Precio/.test(hayCol)&&secL.some(s=>/especificaci/.test(s))&&secL.some(s=>/Reglas/.test(s))&&secL.length===2,'Datos de Laboratorio: Límites de calidad y Reglas, sin Precios (columnas: '+hayCol+')');
await pl.setViewportSize({width:1280,height:860});await pl.evaluate(()=>document.querySelectorAll('details.card').forEach(d=>d.open=true));await pl.waitForTimeout(300);await shot(pl,'A3_lab_datos_1280',true);
// Cambiar límite (MV humedad 8 → 10) y regla (humedad 1 → 2 % por punto)
const inp=await pl.$('input[data-tp="MV"][data-k="humedad_max"]');await inp.fill('10');await inp.dispatchEvent('change');await pl.waitForTimeout(500);
await pl.evaluate(()=>{document.querySelector('#fx-reglas').open=true});await pl.fill('#rg_castigo_humedad_por_punto','2');await pl.click('#fReglas button.pri');await pl.waitForTimeout(500);
const d1=JSON.parse(await snap(pl));ok(+espDe(d1).MV.humedad_max===10&&rgDe(d1).castigo_humedad_por_punto===2,'Límite MV humedad = 10 % y regla humedad = 2 % por punto guardados');
const viejos=await D(pl,ids=>ids.map(id=>{const a=__D.analisis_lab.find(x=>x.viaje_id===id);return[a.castigo_pct,a.semaforo,a.precio_ton]}),ids.slice(0,10));
ok(viejos.every((x,i)=>x[0]===res[i].a.castigo_pct&&x[1]===res[i].a.semaforo&&x[2]===res[i].a.precio_ton),'Los 10 análisis anteriores NO cambiaron (muestra 4 sigue en '+viejos[3][0]+' %)');
await hash(pl,'#laboratorio');await pl.setViewportSize({width:390,height:844});
res.push(await analizar(pl,10,ids[10],CASOS[10][2]));
ok(res[10].a.castigo_pct===1&&res[3].a.castigo_pct===2.5,'Mismo resultado de humedad (10,5 %): antes del cambio 2,5 %, después 1,0 % ((10,5−10)×2)');
await hash(pl,'#laboratorio');await pl.setViewportSize({width:1280,height:860});await pl.waitForTimeout(300);await shot(pl,'A4_lab_1280');
// KPI de la pantalla
const kp=await pl.$$eval('.kp .k',x=>x.map(k=>k.textContent.replace(/\s+/g,' ').trim()));R.push('INFO KPI Laboratorio: '+kp.join(' | '));
S=await snap(pl);await pl.close();

/* ============ Precio congelado: el ADMIN cambia el precio de MV ============ */
const pp=await page(1280,'rol=admin',S);await hash(pp,'#maestros');await pp.evaluate(()=>document.querySelectorAll('details.card').forEach(d=>d.open=true));
const ip=await pp.$('input[data-tp="MV"][data-k="precio_ton"]');const pMV0=+await ip.inputValue();await ip.fill(String(pMV0+110000));await ip.dispatchEvent('change');await pp.waitForTimeout(500);
const cong=await D(pp,ids=>ids.map(id=>__D.analisis_lab.find(x=>x.viaje_id===id).precio_ton),ids);
ok(cong.every((x,i)=>x===res[i].esp.precio),`Precio MV cambiado de ${pMV0} a ${pMV0+110000}: los 11 análisis conservan su precio (${[...new Set(cong)].join(', ')})`);
// Un análisis NUEVO (viaje pendiente del simulador) toma el precio nuevo
const pend=await D(pp,()=>{const v=__D.viajes.find(v=>v.acopio_id==='A1'&&v.peso_salida_kg!=null&&!__D.analisis_lab.some(a=>a.viaje_id===v.id));return v&&v.id});
if(pend){await hash(pp,'#laboratorio');const r=await analizar(pp,0,pend,{hum:6,cen:8,mv:26,az:.7,fsi:7});ok(+r.a.precio_ton===pMV0+110000,'Análisis nuevo después del cambio toma el precio nuevo: '+r.a.precio_ton)}
// Ficha del viaje 6 (MV) muestra el precio congelado
await hash(pp,'#inicio');await pp.evaluate(id=>{const b=document.createElement('button');b.dataset.v=id;b.id='tmpv';document.body.appendChild(b)},ids[6]);await pp.click('#tmpv');await pp.waitForTimeout(300);
const fich=await pp.textContent('#mbox');ok(fich.includes(pMV0.toLocaleString('es-CO')),'Ficha del viaje '+ids[6]+' muestra el precio aplicado congelado $ '+pMV0.toLocaleString('es-CO'));
S=await snap(pp);await pp.close();

/* ============ B) CONTABILIDAD ============ */
const pc=await page(1280,'rol=contabilidad',S);
const menuC=await pc.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()));R.push('INFO Menú contabilidad: '+menuC.join(','));
for(const h of ['#bascula','#usuarios','#hornos','#laboratorio','#patio','#acopios','#empresa']){await hash(pc,h);const t=await pc.textContent('h1');ok(!/Báscula|Usuarios|Hornos|Laboratorio|Patio|Acopios/.test(t),'Contabilidad no entra a '+h+' (queda en "'+t+'")')}
await hash(pc,'#maestros');const secC=await pc.$$eval('details.card summary',x=>x.map(s=>s.textContent.trim()));R.push('INFO Datos de contabilidad: '+secC.join(' | '));
await hash(pc,'#pagos');await pc.click('[data-pr="30"]');await pc.waitForTimeout(600);
// Por liquidar: qué viajes entran
const dC=JSON.parse(await snap(pc)),hoyS=await pc.evaluate(()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())});
const desde=await pc.evaluate(()=>{const d=new Date();d.setDate(d.getDate()-29);const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())});
const lab=id=>dC.analisis_lab.find(a=>a.viaje_id===id);
const pendLiq=dC.viajes.filter(v=>v.acopio_id==='A1'&&v.fecha>=desde&&v.fecha<=hoyS&&v.peso_salida_kg!=null&&lab(v.id)&&!v.liquidacion_id);
const sinPilaEnLista=pendLiq.filter(v=>!v.pila_id&&lab(v.id).semaforo!=='R');
R.push(`INFO Por liquidar (30 días): ${pendLiq.length} viajes; ${sinPilaEnLista.length} sin pila y no rechazados (${sinPilaEnLista.map(v=>v.id).slice(0,5).join(', ')})`);
const PROV='P2';const nomP=dC.proveedores.find(p=>p.id===PROV).nombre;
const fila=await pc.$$eval('table tbody tr',(x,n)=>{const r=x.find(t=>t.textContent.startsWith(n));return r&&[...r.querySelectorAll('td')].map(t=>t.textContent)},nomP);
// Suma a mano: toneladas netas × precio congelado × (1 − castigo/100); rechazados en $0
const cand=pendLiq.filter(v=>v.proveedor_id===PROV&&(v.pila_id||lab(v.id).semaforo==='R')),manoSum=cand.reduce((s,v)=>{const a=lab(v.id),t=(v.peso_entrada_kg-v.peso_salida_kg)/1000;return s+(a.semaforo==='R'?0:t*a.precio_ton*(1-a.castigo_pct/100))},0);
const kgMano=cand.reduce((s,v)=>s+v.peso_entrada_kg-v.peso_salida_kg,0),rechP=cand.filter(v=>lab(v.id).semaforo==='R');
R.push(`INFO ${nomP}: ${cand.length} viajes por liquidar, ${(kgMano/1000).toFixed(3)} t, ${rechP.length} rechazados (valor de rechazados: $ ${Math.round(rechP.reduce((s,v)=>s+(v.peso_entrada_kg-v.peso_salida_kg)/1000*lab(v.id).precio_ton*(1-Math.min(100,lab(v.id).castigo_pct)/100),0))})`);
ok(fila&&Math.abs(pesos(fila[5])-Math.round(manoSum))<=1&&+fila[1]===cand.length,`Pagos muestra ${nomP}: ${fila&&fila[1]} viajes, ${fila&&fila[5]} | a mano ${cand.length} viajes, $ ${Math.round(manoSum).toLocaleString('es-CO')}`);
// Gráfico por proveedor
const barras=await pc.$$eval('.pbars>div',x=>x.map(d=>({n:d.querySelector('.n').textContent,v:d.querySelector('b').textContent,w:parseFloat(d.querySelector('i').style.width)})));
const filasT=await pc.$$eval('table tbody tr',x=>x.map(r=>[...r.querySelectorAll('td')].map(t=>t.textContent)).filter(c=>c.length===7));
ok(barras.length===filasT.length&&barras.every(b=>filasT.some(f=>f[0].startsWith(b.n)&&f[5]===b.v))&&barras.every((b,i)=>i===0||b.w<=barras[i-1].w+0.01),`Gráfico por proveedor: ${barras.length} barras = ${filasT.length} filas de la tabla, mismos valores y ordenadas de mayor a menor`);
await shot(pc,'B1_pagos_1280',true);
// Cerrar liquidación del proveedor
await pc.click(`[data-cerrar="${PROV}"]`);await pc.waitForTimeout(300);const prevTxt=await pc.$$eval('#mbox dd',x=>x.map(d=>d.textContent));await shot(pc,'B2_cerrar_1280');
await pc.click('[data-cerrarok]');await pc.waitForTimeout(1000);
const liq=await D(pc,()=>__D.liquidaciones[0]);const enLiq=await D(pc,id=>__D.viajes.filter(v=>v.liquidacion_id===id).map(v=>v.id),liq.id);
ok(Math.abs(liq.valor_neto-manoSum)<=1&&liq.viajes===cand.length&&Math.abs(liq.toneladas-kgMano/1000)<0.0005,`Liquidación ${liq.numero}: ${liq.viajes} viajes, ${liq.toneladas} t, a pagar $ ${liq.valor_neto} | a mano $ ${manoSum.toFixed(2)} (diferencia $ ${(liq.valor_neto-manoSum).toFixed(2)}); vista previa decía ${prevTxt[6]}`);
ok(enLiq.length===cand.length,'Los '+enLiq.length+' viajes quedaron marcados con la liquidación');
ok(!enLiq.includes(ids[SIN_PILA]),'El viaje sin pila ('+ids[SIN_PILA]+') NO entra en la liquidación (solo viajes completos)');
// Ver liquidación: la suma de filas = total
if(!(await pc.textContent('#mbox')).includes(liq.numero)){await pc.click(`[data-liq="${liq.id}"]`);await pc.waitForTimeout(500)}else R.push('INFO Al cerrar, la App abre sola el detalle de '+liq.numero);
const filasL=await pc.$$eval('#mbox tbody tr',x=>x.map(r=>r.lastElementChild.textContent));const sumaFilas=filasL.reduce((s,t)=>s+pesos(t),0);
ok(Math.abs(sumaFilas-liq.valor_neto)<=filasL.length,`Detalle de ${liq.numero}: suma de ${filasL.length} filas $ ${sumaFilas.toLocaleString('es-CO')} vs total $ ${Math.round(liq.valor_neto).toLocaleString('es-CO')}`);
await shot(pc,'B3_liquidacion_1280');await pc.click('#mbox [data-close]');await pc.waitForTimeout(200);
// Marcar pagada
await pc.click(`[data-pagar="${liq.id}"]`);await pc.waitForTimeout(700);const est=await D(pc,id=>__D.liquidaciones.find(l=>l.id===id).estado,liq.id);
const chip=await pc.$$eval('table tbody tr',(x,n)=>{const r=x.find(t=>t.textContent.includes(n));return r&&r.textContent},liq.numero);
ok(est==='pagada'&&/Pagada/.test(chip),'Liquidación marcada pagada (estado '+est+', pantalla: '+(chip||'').replace(/\s+/g,' ').slice(0,80)+')');
// Proveedor ya no aparece por liquidar
const sigue=await pc.$(`[data-cerrar="${PROV}"]`);ok(!sigue,nomP+' ya no aparece en Por liquidar');
await shot(pc,'B4_pagada_1280',true);
// Viajes liquidados: ficha dice bloqueado; Patio no puede asignarles pila; no hay botón para editarlos
await pc.evaluate(id=>{const b=document.createElement('button');b.dataset.v=id;b.id='tmpv';document.body.appendChild(b)},enLiq[0]);await pc.click('#tmpv');await pc.waitForTimeout(300);
const fl=await pc.textContent('#mbox');ok(/bloqueado/.test(fl)&&!(await pc.$('#mbox input, #mbox [data-edit]')),'Ficha de un viaje liquidado: "(bloqueado)" y sin campos para editar');
await pc.click('#mbox [data-close]');
await pc.setViewportSize({width:390,height:844});await hash(pc,'#inicio');await hash(pc,'#pagos');await pc.waitForTimeout(500);await shot(pc,'B5_pagos_390');
S=await snap(pc);await pc.close();
// Patio con los datos después de liquidar
const pt=await page(1280,'rol=patio',S);const liqSinPila=await D(pt,()=>__D.viajes.filter(v=>v.liquidacion_id&&!v.pila_id).map(v=>v.id));
const ofrecidos=[];for(const id of liqSinPila){if(await pt.$(`[data-asig="${id}"]`))ofrecidos.push(id)}
ok(ofrecidos.length===0,`Patio no puede asignar pila a viajes liquidados (liquidados sin pila: ${liqSinPila.length}; con botón "Descargar aquí": ${ofrecidos.length})`);
await pt.close();

console.log(R.join('\n'));console.log('ERRORES EN PANTALLA:',errs.length?errs.join('\n'):'ninguno');console.log(fallas.length?'FALLAS: '+fallas.length+'\n- '+fallas.join('\n- '):'ERRORES: ninguno');
await b.close();
