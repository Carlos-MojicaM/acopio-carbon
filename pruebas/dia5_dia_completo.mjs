// Día 5 del plan de pruebas: UN DÍA COMPLETO con los 9 roles sobre los mismos datos (simulador).
// Uso: cd /home/claude/tools && node dia5_dia_completo.mjs   (capturas en /home/claude/shots/dia5)
// Recorrido: 20 entradas por báscula (en 4 tandas de 5 camiones) → descargue en pila (patio) → análisis (laboratorio)
// → pesaje de salida (báscula) → 3 cargues de horno y 1 venta de térmico (patio) → deshorne (administrador)
// → liquidación y pago (contabilidad) → revisión en Gerente, Empresa (gerente y administrador de la empresa) y Acopios (superadmin).
// Al final concilia: recibido = en pilas + salidas (+ sin pila); carbón de cada cargue = suma de sus orígenes;
// valor liquidado = suma a mano; y busca estados imposibles. Por último abre las 9 páginas A LA VEZ con el estado final.
// La base pasa de un rol a otro con window.__D0 (como el día 2). Para que la demo automática no agregue viajes en medio
// de la prueba, a la empresa demo se le cambia el NIT en la copia (la demo solo corre con NIT 999999999).
import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',APP='file:///'+(process.env.APPDIR||'/home/claude/acopio-carbon').replace(/^\//,'')+'/index.html',OUT='/home/claude/shots/dia5/';fs.mkdirSync(OUT,{recursive:true});
let mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8');
mock=mock.replace("const sesion=","window.__D=D;if(window.__D0){seed=1+Date.now()%2147483000;for(const k in window.__D0)D[k]=window.__D0[k];const emp=['admin_empresa','gerente_empresa'].includes(ROL),glob=emp||ROL==='superadmin';D.perfiles[0].rol=ROL;D.perfiles[0].acopio_id=glob?null:'A1';D.perfiles[0].empresa_id=emp?'E1':null;D.viajes.forEach(v=>{const k=v.id.slice(0,-4);cons[k]=Math.max(cons[k]||0,+v.id.slice(-3))})}const sesion=");
const qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/dist/qrcode.js','utf8');
const b=await chromium.launch({executablePath:EXE});const errs=[],R=[],fallas=[];
const ok=(c,t)=>{R.push((c?'OK   ':'FALLA')+' '+t);if(!c)fallas.push(t)};const info=t=>R.push('     '+t);
async function page(w,q,snap){const p=await b.newPage({viewport:{width:w,height:w<500?844:860},deviceScaleFactor:w<500?2:1});
  p.on('pageerror',e=>errs.push(q+' '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|net::/.test(m.text()))errs.push(q+' console '+m.text())});
  if(snap)await p.addInitScript(s=>{window.__D0=JSON.parse(s)},snap);
  await p.addInitScript(()=>{const BOG=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});window.tsLocal=d=>{const p={};BOG.formatToParts(new Date(d)).forEach(x=>p[x.type]=x.value);return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute}});
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));
  await p.goto(APP+'?'+q);await p.waitForTimeout(2200);return p}
const hash=async(p,h)=>{await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(800)};
const esperar=async(p,sel,ms=9000)=>{const t=Date.now();while(Date.now()-t<ms){if(await p.$eval(sel,b=>!b.disabled).catch(()=>false))return true;await p.waitForTimeout(150)}return false};
const shot=async(p,n,full=false)=>{await p.evaluate(()=>document.querySelectorAll('.toast').forEach(t=>t.remove()));return p.screenshot({path:OUT+n+'.png',fullPage:full})};
const toastTxt=p=>p.$$eval('.toast',x=>x.map(t=>t.textContent).join(' | ')).catch(()=>'');
const cerrarHoja=async p=>{if(await p.isVisible('#mbox [data-close]').catch(()=>false))await p.click('#mbox [data-close]');await p.waitForTimeout(300)};
const snap=p=>p.evaluate(()=>JSON.stringify(__D));
const num=s=>parseFloat(String(s).replace(/[^\d,.-]/g,'').replace(/\./g,'').replace(',','.'));
const pesos=t=>+String(t).replace(/[^\d-]/g,'');
const menu=p=>p.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()));
process.on('uncaughtException',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});process.on('unhandledRejection',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});
function mano(l,esp,rg){const tr=l.fsi<3?'TE':l.mv<22?'BV':l.mv<31?'MV':'AV',s=esp[tr];let c=0;
  if(l.hum>s.humedad_max)c+=(l.hum-s.humedad_max)*rg.castigo_humedad_por_punto;
  if(l.cen>s.cenizas_max)c+=(l.cen-s.cenizas_max)*rg.castigo_cenizas_por_punto;
  if(l.az>s.azufre_max)c+=(l.az-s.azufre_max)*10*rg.castigo_azufre_por_decima;
  if(s.fsi_min>0&&l.fsi<s.fsi_min)c+=(s.fsi_min-l.fsi)*rg.castigo_fsi_por_punto;
  c=Math.min(c,rg.castigo_maximo);const rech=l.cen>s.cenizas_max+rg.rechazo_cenizas_sobre_max||l.az>s.azufre_max+rg.rechazo_azufre_sobre_max;
  return{tipo:tr,castigo:rech?100:Math.round(c*100)/100,sem:rech?'R':c>0?'A':'V',precio:+s.precio_ton}}
const espDe=d=>Object.fromEntries(d.especificaciones.filter(e=>e.acopio_id==='A1').map(e=>[e.tipo_id,e]));
const rgDe=d=>Object.fromEntries(Object.entries(d.configuracion.find(c=>c.acopio_id==='A1'&&c.clave==='reglas_calidad').valor).map(([k,v])=>[k,+v]));

// Conciliación y estados imposibles, calculados sobre los datos crudos (no con el código de la App)
function conciliar(D){const A='A1',neto=v=>v.peso_salida_kg==null?null:v.peso_entrada_kg-v.peso_salida_kg;
  const vs=D.viajes.filter(v=>v.acopio_id===A),pilas=D.pilas.filter(p=>p.acopio_id===A),sal=D.salidas_pila.filter(s=>s.acopio_id===A||pilas.some(p=>p.id===s.pila_id));
  const lab=id=>D.analisis_lab.find(a=>a.viaje_id===id),origen=sid=>D.salidas_origen.filter(o=>o.salida_id===sid);
  const recibido=vs.filter(v=>neto(v)!=null).reduce((a,v)=>a+neto(v),0),sinPila=vs.filter(v=>neto(v)!=null&&!v.pila_id).reduce((a,v)=>a+neto(v),0);
  const saldoP=pilas.map(p=>{const e=vs.filter(v=>v.pila_id===p.id&&neto(v)!=null).reduce((a,v)=>a+neto(v),0),s=sal.filter(x=>x.pila_id===p.id).reduce((a,x)=>a+x.kg,0);return{n:p.nombre,id:p.id,e,s,saldo:e-s}});
  const enPilas=saldoP.reduce((a,p)=>a+p.saldo,0),salidas=sal.reduce((a,s)=>a+s.kg,0);
  const imp=[];
  saldoP.filter(p=>p.saldo<0).forEach(p=>imp.push('Pila con saldo negativo: '+p.n+' '+p.saldo+' kg'));
  vs.filter(v=>neto(v)!=null&&neto(v)<=0).forEach(v=>imp.push('Viaje con neto ≤ 0: '+v.id));
  // Lo que sale de cada viaje (por los orígenes) no pasa de su neto, y cada salida suma su peso en orígenes
  const usado={};for(const s of sal)for(const o of origen(s.id))usado[o.viaje_id]=(usado[o.viaje_id]||0)+o.kg;
  Object.entries(usado).forEach(([id,kg])=>{const v=vs.find(x=>x.id===id);if(!v||kg>neto(v)+0.5)imp.push('Viaje '+id+' aporta '+kg+' kg a salidas y pesó '+(v?neto(v):'?'))});
  sal.forEach(s=>{const o=origen(s.id),k=o.reduce((a,x)=>a+x.kg,0);if(Math.abs(k-s.kg)>0.5)imp.push('Salida '+s.id+' de '+s.kg+' kg con orígenes que suman '+k);
    if(o.some(x=>{const v=vs.find(y=>y.id===x.viaje_id);return!v||v.pila_id!==s.pila_id}))imp.push('Salida '+s.id+' con origen en un viaje de otra pila')});
  // Saldo de cada pila = lo que queda de cada viaje de esa pila (neto − lo que ya salió)
  saldoP.forEach(p=>{const rest=vs.filter(v=>v.pila_id===p.id&&neto(v)!=null).reduce((a,v)=>a+neto(v)-(usado[v.id]||0),0);if(Math.abs(rest-p.saldo)>0.5)imp.push('Pila '+p.n+': saldo '+p.saldo+' ≠ restos de sus viajes '+rest)});
  // Cargues
  const cg=D.cargues_horno.filter(c=>c.acopio_id===A).map(c=>{const ss=sal.filter(s=>s.cargue_id===c.id),kgS=ss.reduce((a,s)=>a+s.kg,0),kgO=ss.reduce((a,s)=>a+origen(s.id).reduce((x,o)=>x+o.kg,0),0),h=D.hornos.find(x=>x.id===c.horno_id);
    if(c.carbon_kg!==kgS||kgS!==kgO)imp.push(`Cargue ${c.numero||c.id}: carbón ${c.carbon_kg} kg, salidas ${kgS}, orígenes ${kgO}`);
    if(h&&c.carbon_kg>h.capacidad_t*1000)imp.push('Cargue por encima de la capacidad: '+c.id);
    if(c.fin&&new Date(c.fin)<=new Date(c.inicio))imp.push('Deshorne antes del cargue: '+c.id);
    if(c.coque_kg!=null&&!c.fin)imp.push('Coque sin deshorne: '+c.id);
    if(c.coque_kg!=null&&c.coque_kg>c.carbon_kg)imp.push('Más coque que carbón: '+c.id);
    if(c.fin&&ss.some(s=>new Date(s.fecha)>new Date(c.fin)))imp.push('Carbón agregado después del deshorne: '+c.id);
    return{id:c.id,n:c.numero,horno:h&&h.nombre,kg:c.carbon_kg,kgS,kgO,abierto:!c.fin,coque:c.coque_kg,viajes:new Set(ss.flatMap(s=>origen(s.id).map(o=>o.viaje_id))).size}});
  const abiertos={};D.cargues_horno.filter(c=>c.acopio_id===A&&!c.fin).forEach(c=>{abiertos[c.horno_id]=(abiertos[c.horno_id]||0)+1});Object.entries(abiertos).filter(([,n])=>n>1).forEach(([h])=>imp.push('Horno con 2 cargues abiertos: '+h));
  sal.filter(s=>s.destino==='horno'&&!D.cargues_horno.some(c=>c.id===s.cargue_id)).forEach(s=>imp.push('Salida a horno sin cargue: '+s.id));
  // Liquidaciones y pagos
  const liqs=D.liquidaciones.filter(l=>l.acopio_id===A);
  vs.filter(v=>v.liquidacion_id).forEach(v=>{const l=liqs.find(x=>x.id===v.liquidacion_id),a=lab(v.id);if(!l)imp.push('Viaje '+v.id+' con liquidación inexistente');
    if(neto(v)==null||!a||(!v.pila_id&&a.semaforo!=='R'))imp.push('Viaje liquidado incompleto: '+v.id)});
  liqs.forEach(l=>{const vv=vs.filter(v=>v.liquidacion_id===l.id);if(!vv.length)return;const t=vv.reduce((a,v)=>a+neto(v),0)/1000,val=vv.reduce((s,v)=>{const a=lab(v.id);return s+(a.semaforo==='R'?0:neto(v)/1000*a.precio_ton*(1-Math.min(100,a.castigo_pct)/100))},0);
    if(vv.length!==l.viajes||Math.abs(t-l.toneladas)>0.001||Math.abs(val-l.valor_neto)>1)imp.push(`Liquidación ${l.numero}: guarda ${l.viajes} viajes ${l.toneladas} t $${l.valor_neto}; sus viajes dan ${vv.length}, ${t.toFixed(3)} t, $${val.toFixed(2)}`);
    if(l.estado==='pagada'&&!l.pagado_en)imp.push('Pagada sin fecha: '+l.numero)});
  D.analisis_lab.filter(a=>!D.viajes.some(v=>v.id===a.viaje_id)).forEach(a=>imp.push('Análisis sin viaje: '+a.viaje_id));
  vs.filter(v=>v.peso_salida_kg==null&&D.viajes.filter(x=>x.placa===v.placa&&x.peso_salida_kg==null).length>1).forEach(v=>imp.push('Camión adentro dos veces: '+v.placa));
  return{recibido,enPilas,salidas,sinPila,saldoP,cg,imp:[...new Set(imp)]}}

/* ================= Preparación: estado inicial (sin demo automática) ================= */
const p0=await page(390,'rol=bascula');let S=JSON.parse(await snap(p0));await p0.close();
S.empresas[0].nit='900123456';// la demo automática solo corre con NIT 999999999
const ini=conciliar(S);S=JSON.stringify(S);
info(`Inicio del día (Samacá): recibido ${(ini.recibido/1000).toFixed(1)} t, en pilas ${(ini.enPilas/1000).toFixed(1)} t, salidas ${(ini.salidas/1000).toFixed(1)} t, sin pila ${(ini.sinPila/1000).toFixed(1)} t, cargues ${ini.cg.length}`);
ok(!ini.imp.length,'Estado inicial sin estados imposibles'+(ini.imp.length?': '+ini.imp.slice(0,3).join(' | '):''));

/* ================= 1-4) 20 viajes: báscula → patio → laboratorio → báscula ================= */
R.push('--- 1) Báscula, Patio y Laboratorio: 20 viajes en 4 tandas ---');
const PLACAS=['TSK412','SXT220','BXK301','UAB560','WDE781','WDE233'];
// Resultados de laboratorio: 14 cumplen, 4 con castigo, 1 térmico y 1 rechazo (según el tipo de la mina de cada placa)
const LAB=i=>{const base={MV:{hum:6.5,cen:8.2,mv:26,az:.72,fsi:7},AV:{hum:7,cen:9.5,mv:34,az:.85,fsi:5}};
  return [3,9].includes(i)?{hum:9.6,cen:8.4,mv:26.5,az:.74,fsi:7}:[7,15].includes(i)?{hum:7,cen:12.4,mv:34.5,az:.9,fsi:5}:i===12?{hum:9,cen:12.5,mv:38,az:1.0,fsi:1}:i===18?{hum:6,cen:16.5,mv:26,az:.75,fsi:7}:null};
const ids=[],res=[],prev={};let sacadas=0;
for(let t=0;t<4;t++){const pl=[0,1,2,3,4].map(k=>PLACAS[(t*5+k)%6]);
  // BÁSCULA: entradas
  const pb=await page(390,'rol=bascula',S);if(t===0){ok((await pb.textContent('h1'))==='Báscula','Báscula abre en su pantalla');info('Menú báscula: '+(await menu(pb)).join(','))}
  const tanda=[];
  for(const placa of pl){
    // Regla v2.8: un camión que sigue adentro (del simulador) primero registra su salida
    for(const did of await pb.evaluate(pl=>__D.viajes.filter(v=>v.placa===pl&&v.peso_salida_kg==null).map(v=>v.id),placa)){
      await pb.click('[data-m="salida"]');await pb.waitForTimeout(250);await pb.selectOption('#selSal',did);if(await esperar(pb,'#capS'))await pb.click('#capS');await pb.waitForTimeout(350);sacadas++}
    await pb.click('[data-m="entrada"]').catch(()=>{});await pb.waitForTimeout(150);
    await pb.fill('#inPl',placa);await pb.click('#btnPl');if(!await esperar(pb,'#capE')){ok(false,'Entrada '+placa+' no habilitó la captura');continue}
    const pesoInd=await pb.$eval('#capE',()=>BasculaSimulada&&BasculaSimulada.peso).catch(()=>null);
    await pb.click('#capE');await pb.waitForTimeout(400);const id=await pb.$eval('#mbox .kv dd',d=>d.textContent);await cerrarHoja(pb);tanda.push(id);ids.push(id)}
  if(t===0)await shot(pb,'01_bascula_entrada_390');
  S=await snap(pb);await pb.close();
  // PATIO: descargar en la pila sugerida
  const pp=await page(1280,'rol=patio',S);
  for(const id of tanda){const bt=await pp.$(`[data-asig="${id}"]`);if(!bt){ok(false,'Patio: '+id+' no aparece sin pila');continue}await bt.click();await pp.waitForTimeout(300)}
  if(t===0){await hash(pp,'#patio');await shot(pp,'02_patio_descargue_1280')}
  S=await snap(pp);await pp.close();
  // LABORATORIO
  const pl2=await page(390,'rol=laboratorio',S);const d0=JSON.parse(S),esp=espDe(d0),rg=rgDe(d0);
  for(const id of tanda){const i=ids.indexOf(id),v=d0.viajes.find(x=>x.id===id),l=LAB(i)||{MV:{hum:6.5,cen:8.2,mv:26,az:.72,fsi:7},AV:{hum:7,cen:9.5,mv:34,az:.85,fsi:5},BV:{hum:6,cen:7.5,mv:19,az:.7,fsi:8},TE:{hum:9,cen:12,mv:38,az:1,fsi:1}}[v.tipo_declarado||'MV'];
    const m=mano(l,esp,rg);
    await pl2.selectOption('#selLab',id);await pl2.waitForTimeout(300);for(const k of ['hum','cen','mv','az','fsi'])await pl2.fill('#l_'+k,String(l[k]));await pl2.fill('#l_pc','7400');await pl2.waitForTimeout(150);
    if(i===18)await shot(pl2,'03_laboratorio_rechazo_390');
    await pl2.click('#fL button.pri');await pl2.waitForTimeout(450);await cerrarHoja(pl2);
    const a=await pl2.evaluate(id=>__D.analisis_lab.find(x=>x.viaje_id===id),id);res[i]={m,a};
    ok(a&&a.tipo_real===m.tipo&&a.semaforo===m.sem&&Math.abs(a.castigo_pct-m.castigo)<0.005&&+a.precio_ton===m.precio,`Análisis ${i+1} (${id}): a mano ${m.tipo} ${m.sem} ${m.castigo} % · App ${a&&a.tipo_real} ${a&&a.semaforo} ${a&&a.castigo_pct} %`)}
  S=await snap(pl2);await pl2.close();
  // BÁSCULA: pesaje de salida
  const ps=await page(390,'rol=bascula',S);
  for(const id of tanda){await ps.click('[data-m="salida"]');await ps.waitForTimeout(250);await ps.selectOption('#selSal',id).catch(()=>{});if(!await esperar(ps,'#capS')){ok(false,'Salida '+id+' no habilitó la captura');continue}await ps.click('#capS');await ps.waitForTimeout(400)}
  if(t===3)await shot(ps,'04_bascula_salida_390');
  S=await snap(ps);await ps.close()}
{const d=JSON.parse(S),vs=ids.map(id=>d.viajes.find(v=>v.id===id));
 ok(ids.length===20&&vs.every(v=>v&&v.peso_salida_kg!=null&&v.pila_id&&d.analisis_lab.some(a=>a.viaje_id===v.id)),`20 viajes completos (entrada, pila, análisis y salida): ${ids[0]} … ${ids.at(-1)}`);
 const kg=vs.reduce((a,v)=>a+v.peso_entrada_kg-v.peso_salida_kg,0);prev.kg20=kg;info(`Neto de los 20 viajes: ${(kg/1000).toFixed(3)} t; camiones que ya estaban adentro y salieron antes: ${sacadas}`);
 const sem={V:0,A:0,R:0};res.forEach(r=>sem[r.a.semaforo]++);info(`Laboratorio: ${sem.V} cumplen, ${sem.A} con castigo, ${sem.R} rechazo`);
 const c=conciliar(d);ok(Math.abs(c.enPilas-(ini.enPilas+kg))<0.5,`Pilas después de los 20 viajes: ${(c.enPilas/1000).toFixed(1)} t = inicio ${(ini.enPilas/1000).toFixed(1)} + 20 viajes ${(kg/1000).toFixed(1)} t`)}

/* ================= 5) Patio: 3 cargues de horno y 1 venta de térmico ================= */
R.push('--- 2) Patio: 3 cargues y 1 venta ---');
const ph=await page(1280,'rol=patio',S);await hash(ph,'#patio');
const pilas=await ph.evaluate(()=>Object.fromEntries(__D.pilas.filter(p=>p.acopio_id==='A1').map(p=>[p.tipo_id,p.id])));
// Orden del proceso: patio descarga ANTES del laboratorio, así que el viaje que resultó térmico (13) y el rechazado (19) quedan en la pila de su tipo declarado
const dondeQ=await ph.evaluate(ids=>ids.map(id=>{const v=__D.viajes.find(x=>x.id===id),p=__D.pilas.find(p=>p.id===v.pila_id),a=__D.analisis_lab.find(a=>a.viaje_id===id);return`${id}: declarado ${v.tipo_declarado}, análisis ${a.tipo_real} ${a.semaforo}, quedó en ${p&&p.nombre}`}),[ids[12],ids[18]]);
dondeQ.forEach(t=>info('Después del laboratorio: '+t));
const malBtn=await ph.$$eval('[data-asig]',x=>x.map(b=>b.dataset.asig));
if(await ph.$('text=Pila distinta al análisis')){
  ok(malBtn.includes(ids[12])&&malBtn.includes(ids[18]),'Patio muestra "Pila distinta al análisis" con el térmico y el rechazado ('+malBtn.length+' viajes)');
  await ph.evaluate(()=>[...document.querySelectorAll('h3')].find(h=>/Pila distinta/.test(h.textContent)).scrollIntoView());await shot(ph,'05a_patio_pila_distinta_1280');
  for(const id of [ids[12],ids[18]]){await ph.click(`[data-asig="${id}"]`);await ph.waitForTimeout(500)}
  const pz=await ph.evaluate(ids=>ids.map(id=>__D.viajes.find(v=>v.id===id).pila_id),[ids[12],ids[18]]);
  ok(pz.every(x=>x===pilas.TE),'Térmico y rechazado movidos a la Pila TE: '+(await toastTxt(ph)).slice(0,90));
}else info('HALLAZGO: la App no ofrece mover a su pila los viajes que el laboratorio clasificó distinto (térmico y rechazado quedan en la pila MV)');
const saldoTE0=await ph.evaluate(id=>{const v=__D.viajes.filter(v=>v.pila_id===id&&v.peso_salida_kg!=null).reduce((a,v)=>a+v.peso_entrada_kg-v.peso_salida_kg,0);return v-__D.salidas_pila.filter(s=>s.pila_id===id).reduce((a,s)=>a+s.kg,0)},pilas.TE);
info(`Saldo de la pila TE antes de la venta: ${(saldoTE0/1000).toFixed(1)} t`);
await hash(ph,'#patio');
const vTE=await ph.evaluate(id=>__D.viajes.find(v=>v.id===id).pila_id,ids[12]),pilaVenta=saldoTE0>=12500?pilas.TE:vTE;
if(pilaVenta!==pilas.TE)info('La pila TE no tiene carbón: la venta del térmico se registra desde la pila donde quedó el viaje térmico');
await ph.click(`[data-sal="${pilaVenta}"]`);await ph.waitForTimeout(300);await ph.check('#fSal input[value=venta]');await ph.fill('#sT','12.5');await ph.fill('#sCl','Termoeléctrica Paipa (prueba)');await ph.fill('#sR','R-D5-001');await ph.fill('#sPl','XYZ123');
await shot(ph,'05_patio_venta_1280');await ph.click('#fSal button.pri');await ph.waitForTimeout(700);
const venta=await ph.evaluate(()=>__D.salidas_pila.find(s=>s.destino==='venta'&&s.remision==='R-D5-001'));
ok(venta&&venta.kg===12500,'Venta de térmico: 12,5 t a Termoeléctrica Paipa ('+(venta?venta.kg+' kg, remisión '+venta.remision:'no se guardó')+'); saldo TE antes '+(saldoTE0/1000).toFixed(1)+' t');
await hash(ph,'#hornos');const libres=await ph.$$eval('[data-cargar]',x=>x.map(b=>b.dataset.cargar));info('Hornos libres: '+libres.length);
const MEZ=[{MV:40,AV:30},{MV:50,AV:20},{AV:35,MV:30}],MIN=[75,60,45],nuevos=[];
for(let i=0;i<3;i++){const h=libres[i];await ph.click(`[data-cargar="${h}"]`);await ph.waitForTimeout(400);
  await ph.evaluate(m=>{document.getElementById('cgF').value=tsLocal(new Date(Date.now()-m*6e4))},MIN[i]);
  for(const[t,v]of Object.entries(MEZ[i]))await ph.fill(`#fCargue [name="p_${pilas[t]}"]`,String(v));
  await ph.dispatchEvent('#fCargue .mx input','input');await ph.waitForTimeout(150);const tot=await ph.textContent('#cgTot');
  if(i===2)await shot(ph,'06_cargue_mezcla_1280');
  await ph.click('#fCargue button.pri');await ph.waitForTimeout(900);
  const c=await ph.evaluate(h=>__D.cargues_horno.find(c=>c.horno_id===h&&!c.fin),h);nuevos.push(c);const esp=Object.values(MEZ[i]).reduce((a,b)=>a+b,0)*1000;
  ok(c&&c.carbon_kg===esp,`Cargue ${i+1} (${c?c.numero:'?'}, ${h}): ${Object.entries(MEZ[i]).map(([t,v])=>t+' '+v+' t').join(' + ')} = ${esp/1000} t; pantalla "${tot.trim()}"`);if(!c){info(await toastTxt(ph));await cerrarHoja(ph)}}
await hash(ph,'#hornos');await shot(ph,'07_hornos_cargados_1280',true);
{const r=await ph.evaluate(async te=>{const o=__D.salidas_origen.find(o=>__D.viajes.find(v=>v.id===o.viaje_id).pila_id!==te);const r=await window.supabase.createClient().from('viajes').update({pila_id:te}).eq('id',o.viaje_id);return[o.viaje_id,r.error?r.error.message:'PERMITIDO',__D.viajes.find(v=>v.id===o.viaje_id).pila_id!==te]},pilas.TE);
 ok(r[1]!=='PERMITIDO'&&r[2],`Mover de pila un viaje que ya tuvo salidas (${r[0]}): rechazado ("${r[1]}")`)}
S=await snap(ph);await ph.close();

/* ================= 6) Deshorne (administrador del acopio) ================= */
R.push('--- 3) Deshorne ---');
const pa=await page(1280,'rol=admin',S);await hash(pa,'#hornos');
ok(await pa.evaluate(()=>!document.body.innerText.includes('Demo al día')),'Sin demo automática (NIT cambiado en la copia): los datos solo cambian por la prueba');
await pa.click(`[data-deshornar="${nuevos[0].id}"]`);await pa.waitForTimeout(800);
await pa.evaluate(()=>{document.getElementById('dF').value=tsLocal(new Date())});await pa.fill('#dQ','51.1');
for(const[k,v]of Object.entries({cen:11.8,mv:1.0,az:.68,hum:3.0,csr:63.5,cri:26.8}))await pa.fill('#dq_'+k,String(v));
await shot(pa,'08_deshorne_1280');await pa.click('#fDesh button.pri');await pa.waitForTimeout(900);
const c1=await pa.evaluate(id=>__D.cargues_horno.find(c=>c.id===id),nuevos[0].id);
ok(c1&&c1.fin&&c1.coque_kg===51100,`Deshorne del cargue 1: coque ${c1&&c1.coque_kg/1000} t de ${c1&&c1.carbon_kg/1000} t = ${c1?(c1.coque_kg/c1.carbon_kg*100).toFixed(1):'?'} %, CSR ${c1&&c1.coque_csr}`);
await pa.waitForTimeout(1800);const kH=await pa.$$eval('.kp .k',x=>x.map(k=>k.innerText.replace(/\s+/g,' ').trim()));info('Hornos (admin): '+kH.join(' | '));
// Origen del cargue 1 en pantalla
const tor=await pa.$(`[data-tcar="${nuevos[0].id}"]`);if(tor){await tor.click();await pa.waitForTimeout(700);info('Origen cargue 1 en pantalla: '+(await pa.textContent('#mbox')).replace(/\s+/g,' ').slice(0,160));await shot(pa,'09_origen_cargue_1280');await cerrarHoja(pa)}
S=await snap(pa);await pa.close();

/* ================= 7) Contabilidad: liquidar y pagar ================= */
R.push('--- 4) Contabilidad: liquidación y pago ---');
const pc=await page(1280,'rol=contabilidad',S);info('Menú contabilidad: '+(await menu(pc)).join(','));
await hash(pc,'#pagos');await pc.click('[data-pr="30"]').catch(()=>{});await pc.waitForTimeout(700);await shot(pc,'10_pagos_por_liquidar_1280',true);
const provs=await pc.$$eval('[data-cerrar]',x=>x.map(b=>b.dataset.cerrar));info('Proveedores por liquidar: '+provs.length);
let totLiq=0,totMano=0;const liqIds=[];
for(const pv of provs){const dC=JSON.parse(await snap(pc));
  const {hoyS,desde}=await pc.evaluate(()=>{const p=n=>String(n).padStart(2,'0'),f=d=>d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()),d=new Date(),e=new Date();e.setDate(e.getDate()-29);return{hoyS:f(d),desde:f(e)}});
  const lab=id=>dC.analisis_lab.find(a=>a.viaje_id===id);
  const cand=dC.viajes.filter(v=>v.acopio_id==='A1'&&v.proveedor_id===pv&&v.fecha>=desde&&v.fecha<=hoyS&&v.peso_salida_kg!=null&&lab(v.id)&&!v.liquidacion_id&&(v.pila_id||lab(v.id).semaforo==='R'));
  const m=cand.reduce((s,v)=>{const a=lab(v.id),t=(v.peso_entrada_kg-v.peso_salida_kg)/1000;return s+(a.semaforo==='R'?0:t*a.precio_ton*(1-a.castigo_pct/100))},0);
  await pc.click(`[data-cerrar="${pv}"]`);await pc.waitForTimeout(400);await pc.click('[data-cerrarok]');await pc.waitForTimeout(1000);await cerrarHoja(pc);
  const l=await pc.evaluate(pv=>__D.liquidaciones.filter(l=>l.proveedor_id===pv).sort((a,b)=>String(b.creado_en||'').localeCompare(String(a.creado_en||'')))[0],pv);
  const n=dC.proveedores.find(p=>p.id===pv).nombre,mios=cand.filter(v=>ids.includes(v.id)).length;
  ok(l&&l.viajes===cand.length&&Math.abs(l.valor_neto-m)<=1,`${l&&l.numero} ${n}: ${l&&l.viajes} viajes (${mios} de hoy), ${l&&l.toneladas} t, $${l&&Math.round(l.valor_neto).toLocaleString('es-CO')} = a mano $${Math.round(m).toLocaleString('es-CO')}`);
  totLiq+=l?l.valor_neto:0;totMano+=m;if(l)liqIds.push(l.id)}
ok(Math.abs(totLiq-totMano)<=provs.length,`Total liquidado $${Math.round(totLiq).toLocaleString('es-CO')} = suma a mano $${Math.round(totMano).toLocaleString('es-CO')}`);
await hash(pc,'#pagos');await pc.waitForTimeout(500);
for(const id of liqIds){const bt=await pc.$(`[data-pagar="${id}"]`);if(bt){await bt.click();await pc.waitForTimeout(700);await cerrarHoja(pc)}}
const est=await pc.evaluate(ids=>ids.map(id=>__D.liquidaciones.find(l=>l.id===id).estado),liqIds);
ok(est.length&&est.every(e=>e==='pagada'),`Marcadas como pagadas: ${est.filter(e=>e==='pagada').length} de ${est.length}`);
{const quedan=await pc.$$eval('[data-cerrar]',x=>x.length);ok(quedan===0,'Por liquidar queda vacío ('+quedan+' proveedores)')}
await hash(pc,'#pagos');await pc.waitForTimeout(500);await shot(pc,'11_pagos_pagadas_1280',true);
{const sin=await pc.evaluate(ids=>__D.viajes.filter(v=>ids.includes(v.id)&&!v.liquidacion_id).map(v=>v.id),ids);ok(sin.length===0,'Los 20 viajes del día quedaron liquidados'+(sin.length?' — faltan '+sin.join(', '):''))}
S=await snap(pc);await pc.close();

/* ================= 8) Revisión: Gerente, Empresa y Acopios ================= */
R.push('--- 5) Revisión: Gerente, Empresa y Acopios ---');
const manoHoy=d=>{const p=n=>String(n).padStart(2,'0'),x=new Date(),t=x.getFullYear()+'-'+p(x.getMonth()+1)+'-'+p(x.getDate());
  const vs=d.viajes.filter(v=>v.acopio_id==='A1'&&v.fecha===t).map(v=>({...v,al:d.analisis_lab.find(a=>a.viaje_id===v.id)})),done=vs.filter(v=>v.peso_salida_kg!=null),neto=v=>v.peso_entrada_kg-v.peso_salida_kg;
  return{n:vs.length,kg:done.reduce((s,v)=>s+neto(v),0),val:done.filter(v=>v.al).reduce((s,v)=>{const b=neto(v)/1000*v.al.precio_ton;return s+b-b*Math.min(100,v.al.castigo_pct)/100},0),nr:vs.filter(v=>v.al&&v.al.semaforo==='R').length}};
const MH=manoHoy(JSON.parse(S));info(`Hoy a mano: ${MH.n} viajes, ${(MH.kg/1000).toFixed(1)} t, $${Math.round(MH.val).toLocaleString('es-CO')}, ${MH.nr} rechazados`);
const pg=await page(1280,'rol=gerente',S);info('Menú gerente: '+(await menu(pg)).join(','));
{const hero={t:Math.round(+(await pg.getAttribute('.hero .big .cnt','data-to')))/1000,v:Math.round(+(await pg.getAttribute('.hero .ln b .cnt','data-to')))};
 const kp=await pg.$$eval('.kp .k',x=>x.map(k=>{const c=k.querySelector('.cnt');return (c?Math.round(+c.dataset.to):'')+' '+k.querySelector('.t').innerText}));
 ok(Math.abs(hero.t-MH.kg/1000)<0.0011,`Gerente hoy: toneladas ${hero.t} t = a mano ${(MH.kg/1000).toFixed(3)} t`);
 ok(Math.abs(hero.v-MH.val)<=1,`Gerente hoy: valor $${hero.v.toLocaleString('es-CO')} = a mano $${Math.round(MH.val).toLocaleString('es-CO')}`);
 ok(parseInt(kp[0])===MH.n&&parseInt(kp[2])===MH.nr,`Gerente hoy: viajes "${kp[0]}" y rechazados "${kp[2]}" = ${MH.n} y ${MH.nr}`);
 const et=await pg.$$eval('.rec .st',x=>x.map(e=>e.getAttribute('aria-label')));info('Recorrido hoy: '+et.join(' · '));
 const liqE=et.find(a=>/Liquidad/i.test(a))||'',fl=+((liqE.match(/faltan (\d+)/)||[])[1]||0);ok(fl===0,'Recorrido "'+liqE+'" = lo que Pagos puede liquidar (0, Por liquidar quedó vacío)')}
await shot(pg,'12_gerente_hoy_1280',true);
// Hornos del gerente: los cargues del día
await hash(pg,'#hornos');await pg.waitForTimeout(1800);const kHg=await pg.$$eval('.kp .k',x=>x.map(k=>k.innerText.replace(/\s+/g,' ').trim()));info('Hornos (gerente): '+kHg.join(' | '));
await pg.close();
{const pm=await page(390,'rol=gerente',S);await shot(pm,'13_gerente_hoy_390',true);await pm.close()}
// Empresa: gerente de la empresa y administrador de la empresa
for(const rol of ['gerente_empresa','admin_empresa']){const pe=await page(1280,'rol='+rol,S);await hash(pe,'#empresa');await pe.click('[data-er="hoy"]').catch(()=>{});await pe.waitForTimeout(1200);
  const E=await pe.evaluate(()=>{const rows=[...document.querySelectorAll('#view table tbody tr')].map(tr=>[...tr.children].map(td=>td.innerText.trim()));return{rows,tot:+(document.querySelector('.kpi.hero .cnt')||{dataset:{to:NaN}}).dataset.to}});
  const f=E.rows.find(x=>x[1]==='SAM01');
  ok(f&&+f[2]===MH.n&&Math.abs(num(f[3])-MH.kg/1000)<0.051&&Math.abs(pesos(f[6])-MH.val)<=1&&+f[5]===MH.nr,`Empresa (${rol}) hoy, Samacá: ${f&&f[2]} viajes, ${f&&f[3]}, ${f&&f[6]}, ${f&&f[5]} rechazos = Gerente/a mano`);
  ok(Math.abs(E.tot-MH.kg)<1,`Empresa (${rol}) total de hoy ${(E.tot/1000).toFixed(1)} t = Samacá ${(MH.kg/1000).toFixed(1)} t (Tasco sin viajes)`);
  if(rol==='gerente_empresa'){await shot(pe,'14_empresa_hoy_1280',true);await hash(pe,'#hornos');const bt=await pe.$$eval('[data-cargar],[data-agregar],[data-deshornar]',x=>x.length);ok(bt===0,'Gerente de la empresa en Hornos: solo consulta ('+bt+' botones de cargar/agregar/deshornar)')}
  await pe.close()}
// Conciliación antes de Acopios
const fin1=conciliar(JSON.parse(S));
// Superadmin: Acopios
const pz=await page(1280,'rol=superadmin',S);await hash(pz,'#acopios');ok(/acopios/i.test(await pz.textContent('h1')),'Superadmin abre Acopios ("'+await pz.textContent('h1')+'")');
const tarj=await pz.evaluate(()=>document.querySelector('#view').innerText.replace(/\s+/g,' ').slice(0,220));info('Acopios: '+tarj);await shot(pz,'15_acopios_superadmin_1280',true);
const S2=await snap(pz);await pz.close();fs.writeFileSync('/home/claude/shots/dia5/estado_final.json',S2);

/* ================= 9) Conciliación final ================= */
R.push('--- 6) Conciliación ---');
for(const [nom,C] of [['después de Gerente y Empresa',fin1],['después de Acopios (segunda revisión)',conciliar(JSON.parse(S2))]]){
  ok(Math.abs(C.recibido-(C.enPilas+C.salidas+C.sinPila))<0.5,`${nom}: recibido ${(C.recibido/1000).toFixed(3)} t = en pilas ${(C.enPilas/1000).toFixed(3)} + salidas ${(C.salidas/1000).toFixed(3)} + sin pila ${(C.sinPila/1000).toFixed(3)} t`);
  ok(!C.imp.length,`${nom}: estados imposibles = ${C.imp.length}`+(C.imp.length?' → '+C.imp.slice(0,5).join(' | '):''))}
{const C=fin1,dia=C.salidas-ini.salidas;
 ok(Math.abs((C.recibido-ini.recibido)-(prev.kg20+0))<0.5||sacadas>0,`Recibido en el día ${((C.recibido-ini.recibido)/1000).toFixed(3)} t (20 viajes ${(prev.kg20/1000).toFixed(3)} t${sacadas?' + '+sacadas+' camiones que ya estaban adentro':''})`);
 ok(Math.abs(dia-(12500+70000+70000+65000))<0.5,`Salidas del día ${(dia/1000).toFixed(1)} t = venta 12,5 + cargues 70 + 70 + 65 t`);
 ok(Math.abs((C.enPilas-ini.enPilas)-((C.recibido-ini.recibido)-(C.sinPila-ini.sinPila)-dia))<0.5,`Cambio en pilas ${((C.enPilas-ini.enPilas)/1000).toFixed(3)} t = recibido con pila − salidas del día`);
 for(const c of C.cg.filter(c=>nuevos.some(n=>n&&n.id===c.id)))ok(c.kg===c.kgS&&c.kg===c.kgO,`Cargue ${c.n} (${c.horno}): carbón ${c.kg/1000} t = salidas ${c.kgS/1000} t = suma de orígenes ${c.kgO/1000} t (${c.viajes} viajes)${c.abierto?', en coquización':', coque '+c.coque/1000+' t'}`);
 info('Saldo por pila al final: '+C.saldoP.map(p=>`${p.n} ${(p.saldo/1000).toFixed(1)} t`).join(' · '))}

/* ================= 10) Las 9 páginas A LA VEZ con el estado final ================= */
R.push('--- 7) 9 roles a la vez ---');
const ROLES=[['bascula',/Báscula/],['patio',/Patio/],['laboratorio',/Laboratorio/],['contabilidad',/Pagos/],['admin',/^Hoy/],['gerente',/^Hoy/],['admin_empresa',/Coquizadora Boyacá/],['gerente_empresa',/Coquizadora Boyacá/],['superadmin',/^Hoy|acopios/i]];
const e0=errs.length;const pags=await Promise.all(ROLES.map(([r])=>page(1280,'rol='+r,S2)));
for(const [i,[r,h]] of ROLES.entries()){const t=await pags[i].textContent('h1');const n=await pags[i].evaluate(()=>__D.viajes.length);ok(h.test(t),`${r}: abre en "${t}" con los mismos datos (${n} viajes)`)}
const nV=await Promise.all(pags.map(p=>p.evaluate(()=>__D.viajes.length)));ok(new Set(nV).size===1,'Las 9 páginas ven el mismo número de viajes: '+nV[0]);
ok(errs.length===e0,'Sin errores de JavaScript al abrir las 9 a la vez');await Promise.all(pags.map(p=>p.close()));

console.log(R.join('\n'));console.log('\nERRORES JS: '+(errs.length?errs.slice(0,10).join('\n'):'ninguno'));
console.log(`\nRESUMEN: ${R.filter(x=>x.startsWith('OK')).length} bien, ${fallas.length} fallas`);await b.close();
