// Día 1 del plan de pruebas: rol Báscula (A) y rol Patio (B) con el simulador.
// Uso: cd /home/claude/tools && node dia1_bascula_patio.mjs [A|B|XSS|todo]
// Revisa los totales contra la "base" del simulador (window.__D) y toma capturas a 390 y 1280 px.
import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',APP='file:///home/claude/acopio-carbon/index.html',OUT='/home/claude/shots/dia1/';fs.mkdirSync(OUT,{recursive:true});
let mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');
// Ajustes solo para esta prueba: exponer la base en memoria y dejar vencido el título de "Mina Las Brisas" (placa GHP317).
mock=mock.replace("const sesion=","window.__D=D;const sesion=").replace("'Tópaga',500","'Tópaga',-3");
const qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/dist/qrcode.js','utf8');
const b=await chromium.launch({executablePath:EXE});const errs=[],R=[],fallas=[];
const ok=(c,t)=>{R.push((c?'OK   ':'FALLA')+' '+t);if(!c)fallas.push(t)};
async function page(w,q,m=mock){const p=await b.newPage({viewport:{width:w,height:w<500?844:860},deviceScaleFactor:w<500?2:1});
  p.on('pageerror',e=>errs.push(q+' '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|net::/.test(m.text()))errs.push(q+' console '+m.text())});
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await p.route(/supabase-js/,r=>r.fulfill({body:m,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));
  await p.goto(APP+'?'+q);await p.waitForTimeout(2200);return p}
const hash=async(p,h)=>{await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(700)};
const D=(p,f,a)=>p.evaluate(f,a);
const esperar=async(p,sel,ms=9000)=>{const t=Date.now();while(Date.now()-t<ms){if(await p.$eval(sel,b=>!b.disabled).catch(()=>false))return true;await p.waitForTimeout(150)}return false};
const shot=async(p,n,full=false)=>{await p.evaluate(()=>document.querySelectorAll('.toast').forEach(t=>t.remove()));return p.screenshot({path:OUT+n+'.png',fullPage:full})};
const modo=process.argv[2]||'todo';
process.on('uncaughtException',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});process.on('unhandledRejection',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});

/* ================= A) BÁSCULA ================= */
if(modo==='A'||modo==='todo'){
 const p=await page(390,'rol=bascula');
 ok((await p.textContent('h1'))==='Báscula','Báscula abre en su pantalla');
 const menu=await p.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()));ok(menu.join(',')==='Báscula,Datos','Menú de báscula = Báscula,Datos ('+menu+')');
 const antes=await D(p,()=>__D.viajes.length);
 const placas=['TSK412','SXT220','BXK301','UAB560','WDE781','WDE233','TSK412','SXT220','BXK301','UAB560','WDE781','WDE233','TSK412','SXT220'];
 const creados=[],hechos=new Set();let sumaNeto=0;
 // Pesaje de salida de un viaje desde la pantalla de Báscula (regla v2.8: un camión adentro no vuelve a entrar sin salir)
 async function salidaDe(id,contar){
  await p.click('[data-m="salida"]');await p.waitForTimeout(250);
  const opts=await p.$$eval('#selSal option',x=>x.map(o=>o.value));
  if(!opts.includes(id)){ok(false,'Salida '+id+': no aparece en la lista de camiones adentro ('+opts.length+' opciones)')}
  else{await p.selectOption('#selSal',id);if(!await esperar(p,'#capS'))ok(false,'Salida '+id+': no habilitó captura');else{
   const peso=await p.evaluate(()=>+document.querySelector('#peso').textContent.replace(/\./g,''));
   await p.click('#capS');await p.waitForTimeout(300);const t=await p.textContent('.toast');
   const v=await D(p,id=>__D.viajes.find(v=>v.id===id),id),tara=await D(p,pl=>__D.vehiculos.find(x=>x.placa===pl).tara_kg,v.placa);
   const neto=v.peso_entrada_kg-v.peso_salida_kg,toastKg=+(t.match(/([\d.]+) kg/)||[0,'0'])[1].replace(/\./g,'');
   if(contar){sumaNeto+=neto;hechos.add(id);ok(v.peso_salida_kg===peso&&toastKg===neto&&Math.abs(peso-tara)<=80,`Salida ${id}: entrada ${v.peso_entrada_kg} − salida ${peso} = ${neto} kg (aviso ${toastKg}; tara ${tara})`)}}}
  await p.click('[data-m="entrada"]');await p.waitForTimeout(200);
 }
 for(const [i,pl] of placas.entries()){
  // Un camión que sigue adentro no debería poder entrar otra vez: se cierra su salida antes de repetir la placa.
  const dentro=await D(p,pl=>__D.viajes.filter(v=>v.placa===pl&&v.peso_salida_kg==null).map(v=>v.id),pl);
  if(dentro.length&&i<6)R.push('INFO '+pl+' ya tenía '+dentro.length+' viaje(s) adentro del simulador: se registra su salida antes de volver a entrar');
  for(const did of dentro)await salidaDe(did,creados.includes(did));
  await p.fill('#inPl',pl.toLowerCase());await p.click('#btnPl');
  const en=await esperar(p,'#capE');if(!en){ok(false,'Entrada '+pl+': el botón de captura nunca se habilitó');continue}
  const peso=await p.evaluate(()=>+document.querySelector('#peso').textContent.replace(/\./g,''));
  await p.click('#capE');await p.waitForTimeout(350);
  const h2=await p.textContent('#mbox h2'),id=await p.$eval('#mbox .kv dd',d=>d.textContent);
  const v=await D(p,id=>__D.viajes.find(v=>v.id===id),id);
  ok(h2==='Viaje creado'&&v&&v.peso_entrada_kg===peso&&v.placa===pl,`Entrada ${i+1} ${pl}: ${id}, ${peso} kg (indicador = base)`);
  if(i===0)await shot(p,'A1_bascula_ticket_390');
  await p.click('#mbox [data-close]');creados.push(id);
  if(i===0){const otra=await page(1280,'rol=bascula');await otra.fill('#inPl','TSK412');await otra.click('#btnPl');await esperar(otra,'#capE');await shot(otra,'A2_bascula_entrada_1280');await otra.close()}
 }
 // Placa nueva
 await p.fill('#inPl','zzz 999');await p.click('#btnPl');await p.waitForTimeout(250);
 ok(/no está registrada/.test(await p.textContent('.block.aviso')),'Placa nueva ZZZ999 avisa que no está registrada');
 // v2.11 (decisión de Carlos): Báscula ya no registra vehículos; lo hace el administrador de la empresa
 ok(!(await p.$('#regV'))&&/administrador de la empresa/.test(await p.textContent('#view')),'Báscula no registra el vehículo nuevo: pide al administrador de la empresa');
 await D(p,()=>{__D.vehiculos.push({acopio_id:'A1',placa:'ZZZ999',proveedor_id:'P0',mina_id:'M0',tara_kg:11800,clase:'Sencillo'})});// lo registra el administrador de la empresa
 await p.fill('#inPl','');await p.fill('#inPl','zzz 999');await p.click('#btnPl');await p.waitForTimeout(250);
 ok(await D(p,()=>!!__D.vehiculos.find(v=>v.placa==='ZZZ999'&&v.tara_kg===11800)),'Vehículo ZZZ999 registrado (por el administrador de la empresa) con tara 11.800 kg');
 if(await esperar(p,'#capE')){const peso=await p.evaluate(()=>+document.querySelector('#peso').textContent.replace(/\./g,''));await p.click('#capE');await p.waitForTimeout(350);const id=await p.$eval('#mbox .kv dd',d=>d.textContent);ok(peso>11800,'Entrada 15 ZZZ999: '+id+', '+peso+' kg');creados.push(id);await p.click('#mbox [data-close]')}else ok(false,'Entrada ZZZ999 no habilitó captura');
 ok(creados.length===15&&(await D(p,()=>__D.viajes.length))-antes===15,'15 viajes nuevos en la base ('+creados.length+')');
 // Doble entrada de un camión que ya está adentro
 await p.fill('#inPl','TSK412');await p.click('#btnPl');const dob=await esperar(p,'#capE',5000);
 ok(!dob&&/ya está adentro/.test((await p.$$eval('.block:not(.aviso)',x=>x.map(e=>e.textContent).join(' ')))),'TSK412 adentro: la App bloquea la doble entrada (regla v2.8)');
 await p.click('#simBaj');
 // Salidas
 for(const id of creados.filter(x=>!hechos.has(x)))await salidaDe(id,true);
 R.push('INFO Neto total de los 15 viajes: '+sumaNeto+' kg = '+(sumaNeto/1000).toFixed(1)+' t');
 // Lista de "dentro" vacía para los 15
 const quedan=await D(p,ids=>__D.viajes.filter(v=>ids.includes(v.id)&&v.peso_salida_kg==null).length,creados);ok(quedan===0,'Ningún viaje del día 1 quedó adentro');
 // Bloqueos
 await p.click('[data-m="entrada"]');await p.waitForTimeout(200);
 await p.fill('#inPl','LNZ812');await p.click('#btnPl');await p.waitForTimeout(2500);
 const bl1=await p.$$eval('.block:not(.aviso)',x=>x.map(e=>e.textContent));ok(bl1.some(t=>/RUCOM/.test(t))&&await p.$eval('#capE',b=>b.disabled),'LNZ812 (Minas El Tunal) bloqueado por RUCOM vencido: '+bl1.join(' | '));
 await p.$eval('.block:not(.aviso)',e=>e.scrollIntoView({block:'center'}));await shot(p,'A3_bloqueo_rucom_390');
 await p.fill('#inPl','GHP317');await p.click('#btnPl');await p.waitForTimeout(2500);
 const bl2=await p.$$eval('.block:not(.aviso)',x=>x.map(e=>e.textContent));ok(bl2.some(t=>/[Tt]ítulo/.test(t))&&await p.$eval('#capE',b=>b.disabled),'GHP317 (Mina Las Brisas) bloqueado por título vencido: '+bl2.join(' | '));
 // Forzar el botón deshabilitado desde la consola (lo que haría alguien que "se salta" la App)
 const n0=await D(p,()=>__D.viajes.length);await p.evaluate(()=>{const c=document.querySelector('#capE');c.disabled=false;c.click()});await p.waitForTimeout(400);
 const n1=await D(p,()=>__D.viajes.length);ok(n1===n0,'Con el botón forzado la App no crea el viaje bloqueado ('+(n1-n0)+' creados)');
 // Pantallas prohibidas
 for(const h of ['pagos','patio','hornos','laboratorio','usuarios','inicio']){await hash(p,'#'+h);const t=await p.textContent('h1');ok(t==='Báscula','#'+h+' → muestra "'+t+'"')}
 await hash(p,'#maestros');const sec=await p.$$eval('#view details summary',x=>x.map(s=>s.textContent.trim()));
 ok(sec.length===1&&/^Vehículos/.test(sec[0]),'Datos de báscula solo muestra: '+sec.join(', '));
 await shot(p,'A4_datos_bascula_390');
 await p.close();
}

/* ================= B) PATIO ================= */
if(modo==='B'||modo==='todo'){
 const p=await page(390,'rol=patio');
 ok((await p.textContent('h1'))==='Patio','Patio abre en su pantalla');
 const saldoBase=()=>D(p,()=>{const ne=v=>v.peso_salida_kg==null?null:v.peso_entrada_kg-v.peso_salida_kg;return __D.pilas.filter(x=>x.acopio_id==='A1').map(pi=>{const e=__D.viajes.filter(v=>v.pila_id===pi.id&&ne(v)!=null).reduce((a,v)=>a+ne(v),0),s=__D.salidas_pila.filter(x=>x.pila_id===pi.id).reduce((a,x)=>a+x.kg,0),o=__D.salidas_origen.filter(x=>__D.salidas_pila.some(s=>s.id===x.salida_id&&s.pila_id===pi.id)).reduce((a,x)=>a+x.kg,0);return{id:pi.id,n:pi.nombre,tipo:pi.tipo_id,ent:e,sal:s,orig:o,saldo:e-s}})});
 // Se lee el valor final de la cifra (data-to), no el texto, porque la cifra sube con animación.
 const tUI=async()=>Object.fromEntries(await p.$$eval('.pila',x=>x.map(e=>[e.querySelector('h3').textContent,(+e.querySelector(':scope > .t .cnt').dataset.to/1000).toLocaleString('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1})+' t'])));
 const fT=kg=>(kg/1000).toLocaleString('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1})+' t';
 // 1. Descargar pendientes
 const pend0=await p.$$eval('[data-asig]',x=>x.length);let n=0;
 const teId=await D(p,()=>__D.pilas.find(x=>x.acopio_id==='A1'&&x.tipo_id==='TE').id);let aTE=0;
 while(await p.$('[data-asig]')&&n<60){const id=await p.$eval('[data-asig]',b=>b.dataset.asig);
  // Los dos primeros viajes ya pesados van a la pila de térmico (el simulador no trae carbón térmico).
  if(aTE<2&&await D(p,id=>__D.viajes.find(v=>v.id===id).peso_salida_kg!=null,id)){await p.selectOption(`select[data-pila="${id}"]`,teId);aTE++}
  await p.click('[data-asig]');await p.waitForTimeout(250);n++}
 const sinPila=await D(p,()=>__D.viajes.filter(v=>v.acopio_id==='A1'&&!v.pila_id).length);
 ok(pend0>0&&sinPila===0,`Descargados ${n} de ${pend0} viajes pendientes; quedan sin pila en la base: ${sinPila}`);
 // 2. Saldos
 let sb=await saldoBase(),ui=await tUI();
 for(const s of sb)ok(ui[s.n]===fT(Math.max(0,s.saldo))&&s.sal===s.orig,`${s.n}: entradas ${fT(s.ent)} − salidas ${fT(s.sal)} = ${fT(s.saldo)} (pantalla ${ui[s.n]}; origen de salidas ${fT(s.orig)})`);
 await shot(p,'B1_patio_390',true);
 // 3. Tres ventas desde la pila de térmico
 const te=sb.find(s=>s.tipo==='TE');const ventas=[0.10,0.15,0.20].map(f=>Math.max(0.1,Math.floor(te.saldo/1000*f*10)/10));
 R.push('INFO Pila de térmico antes de las ventas: '+fT(te.saldo)+'; ventas de '+ventas.join(', ')+' t');
 for(const [i,t] of ventas.entries()){
  await p.click(`[data-sal="${te.id}"]`);await p.waitForTimeout(250);
  await p.check('#fSal input[value=venta]');await p.fill('#sT',String(t));await p.fill('#sCl','Termoeléctrica Prueba '+(i+1));await p.fill('#sR','R-D1-'+(i+1));await p.fill('#sPl','abc12'+i);
  await p.click('#fSal button.pri');await p.waitForTimeout(500);ok(/Salida de/.test(await p.textContent('.toast').catch(()=>'')),'Venta '+(i+1)+': '+t+' t a Termoeléctrica Prueba '+(i+1));
 }
 const vts=await D(p,()=>__D.salidas_pila.filter(s=>s.destino==='venta'&&/Prueba/.test(s.cliente)));
 ok(vts.length===3&&vts.every(s=>s.placa&&/^ABC12\d$/.test(s.placa)),'3 ventas guardadas con cliente, remisión y placa');
 // 4. Sacar más de lo disponible
 sb=await saldoBase();const te2=sb.find(s=>s.tipo==='TE'),mas=(te2.saldo/1000+5).toFixed(1);
 await p.click(`[data-sal="${te.id}"]`);await p.waitForTimeout(250);await p.check('#fSal input[value=venta]');await p.fill('#sT',mas);await p.fill('#sCl','Exceso');
 const c0=await D(p,()=>__D.salidas_pila.length);await p.click('#fSal button.pri');await p.waitForTimeout(400);
 const valido=await p.$eval('#sT',i=>i.validity.valid);ok(!valido&&(await D(p,()=>__D.salidas_pila.length))===c0,`Pedir ${mas} t de ${fT(te2.saldo)}: el formulario lo impide`);
 await shot(p,'B2_exceso_bloqueado_390');
 await p.$eval('#sT',i=>i.removeAttribute('max'));await p.click('#fSal button.pri');await p.waitForTimeout(400);
 ok(/solo tiene/.test(await p.textContent('.toast').catch(()=>''))&&(await D(p,()=>__D.salidas_pila.length))===c0,'Sin el tope del formulario, la App también lo impide: '+await p.textContent('.toast').catch(()=>''));
 await p.keyboard.press('Escape');
 // 5. Patio no puede anular
 ok((await p.$$('[data-anular]')).length===0,'Patio no ve botones Anular');
 // 6. Hornos: cargar una batería libre con mezcla de 2 pilas y luego agregar carbón
 await hash(p,'#hornos');ok((await p.textContent('h1'))==='Hornos','Patio entra a Hornos');
 const libre=await p.$eval('[data-cargar]',b=>b.dataset.cargar);await p.click(`[data-cargar="${libre}"]`);await p.waitForTimeout(300);
 const pilasMx=await p.$$eval('#fCargue .mx input',x=>x.map(i=>({n:i.name,max:+i.max})));
 const dos=pilasMx.filter(x=>x.max>=20).slice(0,2);ok(dos.length===2,'Hay 2 pilas coquizables con carbón para la mezcla');
 await p.fill(`#fCargue input[name="${dos[0].n}"]`,'40');await p.fill(`#fCargue input[name="${dos[1].n}"]`,'25.5');await p.waitForTimeout(150);
 ok(/65,5 t/.test(await p.textContent('#cgTot')),'Total de la mezcla en pantalla: '+await p.textContent('#cgTot'));
 await shot(p,'B3_cargue_mezcla_390');
 await p.click('#fCargue button.pri');await p.waitForTimeout(600);
 const cg=await D(p,h=>{const c=__D.cargues_horno.find(c=>c.horno_id===h&&!c.fin);return c&&{id:c.id,kg:c.carbon_kg,num:c.numero}},libre);
 ok(cg&&cg.kg===65500,'Salida a horno 1: cargue '+(cg&&cg.num)+' con '+(cg&&cg.kg)+' kg (40 + 25,5 t)');
 await p.click(`[data-agregar="${cg.id}"]`);await p.waitForTimeout(300);await p.fill(`#fCargue input[name="${dos[0].n}"]`,'12');await p.click('#fCargue button.pri');await p.waitForTimeout(600);
 const cg2=await D(p,id=>__D.cargues_horno.find(c=>c.id===id).carbon_kg,cg.id);ok(cg2===77500,'Salida a horno 2 (agregar carbón): el cargue sube a '+cg2+' kg');
 // Agregar más allá de la capacidad del horno (120 t)
 await p.click(`[data-agregar="${cg.id}"]`);await p.waitForTimeout(300);await p.fill(`#fCargue input[name="${dos[0].n}"]`,'50');await p.waitForTimeout(150);
 const aviso=await p.textContent('#cgTot');await p.click('#fCargue button.pri');await p.waitForTimeout(600);const t3=await p.textContent('.toast');const cg3=await D(p,id=>__D.cargues_horno.find(c=>c.id===id).carbon_kg,cg.id);
 ok(cg3===77500&&/capacidad/.test(t3),'Agregar 50 t a un cargue de 77,5 t en horno de 120 t: la App lo impide (regla v2.8). Aviso: '+aviso+' | '+t3);await p.keyboard.press('Escape');
 await shot(p,'B4_hornos_390',true);
 const big=await page(1280,'rol=patio');await hash(big,'#hornos');await shot(big,'B5_hornos_1280');await big.close();
 // 7. Origen: cada salida y cada pila
 const tr=await D(p,()=>__D.salidas_pila.map(s=>({id:s.id,kg:s.kg,o:__D.salidas_origen.filter(o=>o.salida_id===s.id).reduce((a,o)=>a+o.kg,0)})));
 ok(tr.every(s=>s.kg===s.o),`Origen de cada salida = su peso (${tr.length} salidas revisadas)`);
 await hash(p,'#patio');sb=await saldoBase();ui=await tUI();
 for(const s of sb){ok(ui[s.n]===fT(Math.max(0,s.saldo))&&s.sal===s.orig,`Tras las salidas ${s.n}: ${fT(s.ent)} − ${fT(s.sal)} = ${fT(s.saldo)} (pantalla ${ui[s.n]})`);
  await p.click(`[data-tpila="${s.id}"]`);await p.waitForTimeout(500);const tt=await p.$eval('#mbox .kp .v',e=>e.textContent).catch(()=>'Sin carbón');
  ok(s.saldo<=0?tt==='Sin carbón':tt===fT(s.saldo),`Origen de ${s.n} suma ${tt} (saldo ${fT(s.saldo)})`);await p.keyboard.press('Escape');await p.waitForTimeout(150)}
 // Origen del cargue y de una venta, desde la pantalla
 await hash(p,'#hornos');await p.click(`[data-tcar="${cg.id}"]`);await p.waitForTimeout(500);ok((await p.$eval('#mbox .kp .v',e=>e.textContent))==='77,5 t','Origen del cargue en pantalla = 77,5 t');await shot(p,'B6_origen_cargue_390');await p.keyboard.press('Escape');
 await hash(p,'#patio');await p.click(`[data-tsal="${vts[0].id}"]`);await p.waitForTimeout(500);ok((await p.$eval('#mbox .kp .v',e=>e.textContent))===fT(vts[0].kg),'Origen de la venta 1 en pantalla = '+fT(vts[0].kg));await p.keyboard.press('Escape');
 await p.close();
}

/* ================= XSS: nombres con HTML en todas las pantallas ================= */
if(modo==='XSS'||modo==='todo'){
 const X='<img src=x onerror="window.__xss=(window.__xss||0)+1">';
 const m=mock.replace("'Carbones del Alto Chicamocha'",JSON.stringify('Prov '+X)).replace("'Mina La Chapa'",JSON.stringify('Mina '+X)).replace("['Pila MV-1'",'['+JSON.stringify('Pila '+X)).replace("nombre:'Batería '+i","nombre:'Bat'+i+"+JSON.stringify(X)).replace("nombre:'Coquizadora Boyacá'","nombre:"+JSON.stringify('Emp '+X)).replace("nombre:'Acopio Samacá'","nombre:"+JSON.stringify('Aco '+X)).replace("nombre:'Operador Báscula'","nombre:"+JSON.stringify('Op '+X));
 let total=0;
 for(const rol of ['superadmin','admin','patio']){const p=await page(1280,'rol='+rol,m);
  for(const h of ['inicio','empresa','acopios','bascula','laboratorio','patio','hornos','pagos','maestros','usuarios']){await hash(p,'#'+h);
   for(const sel of ['[data-tpila]','[data-amp="mezcla"]','.pila']){const e=await p.$(sel);if(e&&h!=='inicio'){await e.click().catch(()=>{});await p.waitForTimeout(400);await p.keyboard.press('Escape')}}}
  await p.evaluate(()=>{document.querySelectorAll('[data-mz]').forEach(b=>b.click())});await p.waitForTimeout(300);
  const n=await p.evaluate(()=>window.__xss||0),vis=await p.evaluate(()=>document.body.innerText.split('onerror=').length-1);total+=n;R.push('INFO XSS rol '+rol+': '+n+' ejecuciones; el texto del ataque se ve escapado '+vis+' veces en la última pantalla');await p.close()}
 ok(total===0,'Ningún nombre con HTML se ejecutó como código (XSS) en 10 pantallas × 3 roles');
}
await b.close();
console.log(R.join('\n'));console.log('\nRESUMEN:',R.filter(x=>x.startsWith('OK')).length,'OK,',fallas.length,'fallas');
console.log('ERRORES:',errs.length?errs.join('\n'):'ninguno');
