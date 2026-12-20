// Portal del proveedor (rol "minero" en la base; v2.11 + v2.12) con el simulador.
// Uso: cd /home/claude/tools && node minero.mjs   (capturas en /home/claude/shots/minero)
// A) el administrador crea un dueño (proveedor) y un ingeniero (una mina) y abre "Enviar acceso";
// B) el dueño ve solo sus viajes, rechazos con motivo y lo liquidado, igual a la cuenta a mano; no entra a otras pantallas;
// C) el ingeniero ve solo su mina y su parte de la liquidación.
import {chromium} from 'playwright';import fs from 'fs';
const EXE=process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',APP='file:///'+(process.env.APPDIR||'/home/claude/acopio-carbon').replace(/^\//,'')+'/index.html',OUT='/home/claude/shots/minero/';fs.mkdirSync(OUT,{recursive:true});
const mock=fs.readFileSync('/home/claude/tools/mock-supabase.js','utf8').replace("const sesion=","window.__D=D;const sesion=");
const qr=fs.readFileSync('/home/claude/tools/node_modules/qrcode-generator/qrcode.js','utf8');
const b=await chromium.launch({executablePath:EXE});const errs=[],R=[],fallas=[];
const ok=(c,t)=>{R.push((c?'OK   ':'FALLA')+' '+t);if(!c)fallas.push(t)};const info=t=>R.push('     '+t);
async function page(w,q){const p=await b.newPage({viewport:{width:w,height:w<500?844:860},deviceScaleFactor:w<500?2:1});
  p.on('pageerror',e=>errs.push(q+' '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|net::/.test(m.text()))errs.push(q+' console '+m.text())});
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());await p.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));await p.route(/qrcode/,r=>r.fulfill({body:qr,contentType:'text/javascript'}));
  await p.goto(APP+'?'+q);await p.waitForTimeout(2400);return p}
const hash=async(p,h)=>{await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(900)};
const shot=async(p,n,full=false)=>{await p.evaluate(()=>document.querySelectorAll('.toast').forEach(t=>t.remove()));return p.screenshot({path:OUT+n+'.png',fullPage:full})};
const pesos=t=>+String(t).replace(/[^\d-]/g,'');
process.on('unhandledRejection',e=>{console.log(R.join('\n'));console.log('EXCEPCIÓN',e);process.exit(1)});

/* A) Solo el administrador de la empresa crea minas, proveedores, vehículos y usuarios de mina */
{const pq=await page(1280,'rol=admin');await hash(pq,'#usuarios');const o=await pq.$$eval('#uRol option',x=>x.map(o=>o.value));ok(!o.includes('minero')&&!(await pq.$('#fUP')),'El administrador del ACOPIO no da acceso a proveedores ('+o.join(', ')+')');
 await hash(pq,'#maestros');await pq.evaluate(()=>document.querySelectorAll('details.card').forEach(d=>d.open=true));
 const f=await pq.evaluate(()=>({fP:!!document.querySelector('#fP'),fM:!!document.querySelector('#fM'),addV:!!document.querySelector('#addV'),seccion:!!document.querySelector('#fx-prov'),fechas:[...document.querySelectorAll('[data-rv],[data-tv]')].every(i=>i.disabled)}));
 ok(f.seccion&&!f.fP&&!f.fM&&!f.addV&&f.fechas,'Administrador del acopio: ve proveedores, minas y vehículos pero no los crea ni cambia '+JSON.stringify(f));await shot(pq,'A0_datos_admin_acopio_1280');await pq.close()}
{const pb=await page(390,'rol=bascula');await pb.fill('#inPl','QQQ999');await pb.click('#btnPl');await pb.waitForTimeout(600);const t=await pb.$eval('#view',x=>x.innerText);ok(!!(await pb.$('#regV')),'Báscula con placa nueva: puede registrar el vehículo (registra vehículo, peso y origen)');await pb.close()}
const pa=await page(1280,'rol=admin_empresa');await hash(pa,'#usuarios');
{await hash(pa,'#maestros');const f=await pa.evaluate(()=>!!document.querySelector('#fP')&&!!document.querySelector('#fM')&&!!document.querySelector('#addV'));ok(f,'Administrador de la EMPRESA: crea proveedores, minas y vehículos');await hash(pa,'#usuarios')}
const opc=await pa.$$eval('#uRol option',x=>x.map(o=>o.value));ok(!opc.includes('minero')&&opc[0]===''&&(await pa.$eval('#uRol',s=>s.value))==='','Personal: el rol no trae ninguno por defecto y no incluye Proveedor ('+opc.join(', ')+')');
ok(!!(await pa.$('#fUP')),'Hay un formulario aparte: "Dar acceso a un proveedor"');
// personal sin elegir rol: no se crea
await pa.fill('#fU [name=nombre]','Sin Rol');await pa.fill('#fU [name=email]','sinrol@prueba.co');await pa.fill('#fU [name=clave]','Clave-12345');await pa.click('#fU button');await pa.waitForTimeout(600);
ok(!(await pa.evaluate(()=>__D.perfiles.some(p=>p.email==='sinrol@prueba.co'))),'Personal sin rol elegido: no se crea (antes quedaba como Báscula)');
// proveedor sin proveedor elegido: no se crea
await pa.fill('#fUP [name=nombre]','Sin Proveedor');await pa.fill('#fUP [name=telefono]','300 111 2233');await pa.fill('#fUP [name=email]','sinprov@prueba.co');await pa.fill('#fUP [name=clave]','Clave-12345');
await pa.click('#fUP button');await pa.waitForTimeout(600);ok(!(await pa.evaluate(()=>__D.perfiles.some(p=>p.email==='sinprov@prueba.co'))),'Sin proveedor no se crea el usuario');
const P='P2',nomP=await pa.evaluate(id=>__D.proveedores.find(p=>p.id===id).nombre,P);
const minas=await pa.evaluate(id=>__D.minas.filter(m=>m.proveedor_id===id).map(m=>m.id),P);
await pa.selectOption('#uProv',P);await pa.waitForTimeout(150);
const opM=await pa.$$eval('#uMina option',x=>x.map(o=>o.value));ok(opM.length===minas.length+1&&minas.every(m=>opM.includes(m)),`Mina muestra solo las de ${nomP} (${opM.length-1}) y "Todas sus minas"`);
await pa.fill('#fUP [name=nombre]','Dueño Prueba');await pa.fill('#fUP [name=telefono]','300 123 4567');await pa.fill('#fUP [name=email]','dueno@prueba.co');await pa.fill('#fUP [name=clave]','Clave-12345');
await shot(pa,'A1_crear_proveedor_1280');await pa.click('#fUP button');await pa.waitForTimeout(1300);
const du=await pa.evaluate(()=>__D.perfiles.find(p=>p.email==='dueno@prueba.co'));ok(du&&du.rol==='minero'&&du.proveedor_id===P&&!du.mina_id&&du.telefono==='+573001234567','Dueño creado: rol Proveedor fijo, proveedor '+(du&&du.proveedor_id)+', todas las minas, celular '+(du&&du.telefono));
const msg=await pa.$eval('#txAcceso',x=>x.value).catch(()=>'');const wa=await pa.$eval('#lnkWa',x=>x.dataset.wa).catch(()=>'');
ok(/dueno@prueba\.co/.test(msg)&&/http|acopios/.test(msg)&&!msg.includes('Clave-12345')&&wa.startsWith('https://wa.me/?text='),'Al crear se abre "Enviar acceso": enlace y correo, sin la contraseña, con botón de WhatsApp');
info('Mensaje: '+msg.replace(/\n+/g,' / ').slice(0,260));await shot(pa,'A2_enviar_acceso_1280');await pa.click('#mbox [data-close]');await pa.waitForTimeout(300);
await pa.selectOption('#uProv',P);await pa.waitForTimeout(150);await pa.selectOption('#uMina',minas[0]);
await pa.fill('#fUP [name=nombre]','Ingeniero Prueba');await pa.fill('#fUP [name=telefono]','3109998877');await pa.fill('#fUP [name=email]','ingeniero@prueba.co');await pa.fill('#fUP [name=clave]','Clave-12345');await pa.click('#fUP button');await pa.waitForTimeout(1300);
const ing=await pa.evaluate(()=>__D.perfiles.find(p=>p.email==='ingeniero@prueba.co'));ok(ing&&ing.mina_id===minas[0],'Ingeniero creado con una sola mina ('+(ing&&ing.mina_id)+')');
await pa.click('#mbox [data-close]').catch(()=>{});await pa.waitForTimeout(300);
const filaTxt=await pa.$$eval('.per',x=>x.map(e=>e.innerText.replace(/\s+/g,' ')).filter(t=>/Prueba/.test(t)));info('Filas: '+filaTxt.join(' || '));
{const dis=await pa.$$eval('.per',x=>x.filter(e=>/Dueño Prueba|Ingeniero Prueba/.test(e.innerText)).map(e=>e.querySelector('select[data-urol]').disabled));ok(dis.length===2&&dis.every(Boolean),'En la lista el rol del proveedor no se puede cambiar')}
ok(filaTxt.some(t=>/Dueño Prueba.*todas sus minas/.test(t))&&filaTxt.some(t=>/Ingeniero Prueba/.test(t)),'La lista muestra proveedor y mina de cada minero');
const envBtns=await pa.$$eval('[data-uenv]',x=>x.length);ok(envBtns>0,'Cada usuario activo tiene "Enviar acceso" ('+envBtns+')');
await pa.click(`[data-uenv="U2"]`).catch(()=>{});await pa.waitForTimeout(300);const mb=await pa.$eval('#txAcceso',x=>x.value);ok(/la báscula/.test(mb),'"Enviar acceso" a Báscula dice qué verá: '+mb.split('\n').find(l=>/Verás/.test(l)));
await pa.click('#mbox [data-close]');await shot(pa,'A3_usuarios_1280',true);await pa.close();

/* B) Dueño (todo el proveedor) y C) ingeniero (una mina) */
for(const [nom,q,mina] of [['Dueño','rol=minero&prov='+P,null],['Ingeniero','rol=minero&prov='+P+'&mina=M9','M9']]){
  R.push('--- '+nom+' ---');
  const p=await page(390,q);
  // El proveedor del simulador tiene 1 mina: para el ingeniero se le crea una 2.ª (M9) con la mitad de sus viajes y se recarga
  if(mina){await p.evaluate(P=>{__D.minas.push({id:'M9',acopio_id:'A1',proveedor_id:P,nombre:'Mina Nueva (prueba)',titulo:'X',municipio:'Samacá',titulo_vence:'2030-01-01',tipos:['MV'],tipo_defecto:'MV'});__D.viajes.filter(v=>v.proveedor_id===P).forEach((v,i)=>{if(i%2)v.mina_id='M9'})},P);await p.click('[data-mr="7"]');await p.waitForTimeout(600);await p.click('[data-mr="30"]');await p.waitForTimeout(900);info('Ingeniero: cabecera "'+(await p.$eval('.cab .mut',x=>x.innerText))+'"')}
  const menu=await p.$$eval('#tabs a',x=>x.map(a=>a.textContent.trim()));ok(menu.length===0,nom+': sin barra de menú (una sola pantalla)'+(menu.length?' — hay: '+menu.join(','):''));
  {const h=await p.evaluate(()=>[document.querySelector('#empNombre').textContent,document.querySelector('header .sub').textContent]);ok(/Proveedor de /.test(h[1])&&!/Coquizadora/.test(h[0]),nom+': la cabecera es la del proveedor ('+h.join(' / ')+'), no la de la empresa compradora')}
  for(const h of ['#inicio','#pagos','#bascula','#patio','#usuarios','#maestros','#hornos','#empresa']){await hash(p,h);const t=await p.textContent('h1');if(t!=='Mis viajes'){ok(false,nom+' entró a '+h+' ('+t+')')}}
  ok(true,nom+': no entra a Gerente, Pagos, Báscula, Patio, Usuarios, Datos, Hornos ni Empresa (siempre "Mis viajes")');
  const M=await p.evaluate(([P,mina])=>{const d=new Date();d.setDate(d.getDate()-29);const pd=n=>String(n).padStart(2,'0'),desde=d.getFullYear()+'-'+pd(d.getMonth()+1)+'-'+pd(d.getDate());
    const vs=__D.viajes.filter(v=>v.acopio_id==='A1'&&v.proveedor_id===P&&(!mina||v.mina_id===mina)&&v.fecha>=desde),lab=id=>__D.analisis_lab.find(a=>a.viaje_id===id);
    const val=v=>{const l=lab(v.id);return(v.peso_entrada_kg-v.peso_salida_kg)/1000*l.precio_ton*(1-Math.min(100,l.castigo_pct)/100)};
    const liq=vs.filter(v=>v.liquidacion_id);const otros=__D.viajes.filter(v=>v.proveedor_id!==P).length;
    return{n:vs.length,kg:vs.filter(v=>v.peso_salida_kg!=null).reduce((a,v)=>a+v.peso_entrada_kg-v.peso_salida_kg,0),rech:vs.filter(v=>lab(v.id)&&lab(v.id).semaforo==='R').length,
      val:liq.reduce((a,v)=>a+val(v),0),nliq:liq.length,otros,ids:vs.map(v=>v.id),
      est:vs.filter(v=>!v.liquidacion_id&&lab(v.id)&&v.peso_salida_kg!=null).reduce((a,v)=>a+(lab(v.id).semaforo==='R'?0:val(v)),0)}},[P,mina]);
  const kp=await p.$$eval('.kp .k',x=>x.map(k=>k.innerText.replace(/\s+/g,' ')));info(nom+' KPI: '+kp.join(' | '));
  ok(parseInt(kp[0])===M.n&&kp[0].includes((M.kg/1000).toLocaleString('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1})),`${nom}: ${M.n} viajes, ${(M.kg/1000).toFixed(1)} t (a mano)`);
  ok(parseInt(kp[3])===M.rech,`${nom}: rechazados ${parseInt(kp[3])} = a mano ${M.rech}`);
  {const h=await p.$eval('.hero .ln',x=>x.innerText.replace(/\s+/g,' '));const li=pesos((h.match(/Liquidado \$ ?[\d.]+/)||['0'])[0]),es=pesos((h.match(/liquidar \$ ?[\d.]+/)||['0'])[0]);
   ok(Math.abs(li-M.val)<=1+M.nliq,`${nom}: liquidado $${li.toLocaleString('es-CO')} = a mano $${Math.round(M.val).toLocaleString('es-CO')} (${M.nliq} viajes)`);
   ok(Math.abs(es-M.est)<=1+M.n,`${nom}: estimado sin liquidar $${es.toLocaleString('es-CO')} = a mano $${Math.round(M.est).toLocaleString('es-CO')} (precio del análisis menos castigo)`)}
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),nom+': sin desborde horizontal a '+(await p.evaluate(()=>innerWidth))+' px');
  const filas=await p.$$eval('.tv',x=>x.map(r=>r.innerText.replace(/\s+/g,' ')));
  ok(filas.length===M.n&&M.ids.every(id=>filas.some(f=>f.includes(id))),`${nom}: la lista tiene sus ${M.n} viajes y ninguno de otro proveedor${mina?' u otra mina':''}`);
  {const malos=await p.$$eval('.tv',x=>x.map(c=>[...c.querySelectorAll('.tv-b b')].map(b=>b.innerText)).filter(([e,s,n])=>s!=='—'&&Math.abs(+e.replace(/\D/g,'')-+s.replace(/\D/g,'')-Math.round(+n.replace(/[^\d,]/g,'').replace(',','.')*1000))>50));
   ok(!malos.length,`${nom}: cada viaje muestra entrada, salida y neto, y entrada − salida = neto${malos.length?' — '+JSON.stringify(malos[0]):''}`)}
  const rech=filas.filter(f=>/Rechazado:/.test(f));ok(rech.length===M.rech&&rech.every(f=>/cenizas|azufre/.test(f)&&/\$ 0/.test(f)&&!/Estimado/.test(f)),`${nom}: cada rechazo dice el motivo y vale $ 0 (${(rech[0]||'—').match(/Rechazado:[^)]*\)/)?.[0]||'sin rechazos'})`);
  const cast=filas.filter(f=>/Castigo [\d,]+ %:/.test(f));info(nom+': ejemplo de castigo: '+((cast[0]||'').match(/Castigo [^)]*\)/)||['—'])[0]);
  ok(filas.filter(f=>/Estimado/.test(f)).every(f=>!/Liquidado|Pagado/.test(f)),nom+': "Estimado" solo en viajes sin liquidar');
  const ls=await p.$$eval('.card',cs=>{const c=cs.find(x=>/^Liquidaciones/.test(x.querySelector('h3')?.textContent||''));return c?[...c.querySelectorAll('.cq>div')].map(d=>[d.querySelector('.n').innerText,d.querySelector('b').innerText]):[]});info(nom+': liquidaciones '+ls.map(r=>r.join(' ')).join(' · '));
  const sumL=ls.reduce((a,r)=>a+pesos(r[1]),0);ok(Math.abs(sumL-M.val)<=ls.length+1,`${nom}: suma de sus liquidaciones $${sumL.toLocaleString('es-CO')} = valor de sus viajes liquidados`);
  {const cq=await p.$$eval('.card',cs=>{const c=cs.find(x=>/^Acumulado/.test(x.querySelector('h3')?.textContent||''));return c?[...c.querySelectorAll('.cq>div b')].map(b=>b.innerText):[]});const tot=cq.reduce((a,x)=>a+pesos(x),0);
   ok(Math.abs(tot-(M.val+M.est))<=M.n+2,`${nom}: el acumulado por calidad suma $${tot.toLocaleString('es-CO')} = liquidado + estimado`)}
  ok(!(await p.evaluate(()=>/humedad_max|precio_ton|cenizas_max|reglas_usadas/i.test(document.querySelector('#view').innerText))),nom+': no aparecen especificaciones internas');
  await p.evaluate(()=>window.scrollTo(0,0));await shot(p,'B_'+nom.toLowerCase()+'_390',true);
  await p.click('[data-mr="7"]');await p.waitForTimeout(800);const n7=parseInt(await p.$eval('.kp .k',k=>k.innerText));info(nom+': 7 días → '+n7+' viajes');
  if(nom==='Dueño'){await p.setViewportSize({width:1280,height:860});await p.click('[data-mr="30"]');await p.waitForTimeout(800);await shot(p,'B_dueno_1280',true)}
  await p.close()}
console.log(R.join('\n'));console.log('\nERRORES JS: '+(errs.length?errs.slice(0,8).join('\n'):'ninguno'));console.log(`\nRESUMEN: ${R.filter(x=>x.startsWith('OK')).length} bien, ${fallas.length} fallas`);await b.close();
